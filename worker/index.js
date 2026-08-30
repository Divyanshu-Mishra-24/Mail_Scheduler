import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import IORedis from 'ioredis';
import { Worker } from 'bullmq';
import { ensureDatabaseSchema, pool, isDatabaseReady } from '../server/db.js';

dotenv.config();

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  tls: process.env.REDIS_URL?.startsWith('rediss://') ? {} : undefined,
});
redisConnection.on('error', () => {});

let transporter = null;

function buildSmtpConfig() {
  const host = process.env.SMTP_HOST || process.env.MAIL_HOST || 'smtp.ethereal.email';
  const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT || 587);
  const secure = String(process.env.SMTP_SECURE ?? process.env.MAIL_SECURE ?? 'false').toLowerCase() === 'true';
  const user = process.env.SMTP_USER || process.env.MAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.MAIL_PASS;

  const auth = user && pass ? { user, pass } : undefined;
  return { host, port, secure, auth };
}

async function initTransporter() {
  const smtpConfig = buildSmtpConfig();

  if (smtpConfig.auth) {
    transporter = nodemailer.createTransport(smtpConfig);
    console.log(`SMTP transport initialized for ${smtpConfig.host}:${smtpConfig.port}`);
    return;
  }

  try {
    const account = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: account.user,
        pass: account.pass,
      },
    });
    console.log('Ethereal test account initialized');
  } catch (error) {
    console.warn('Could not create Ethereal test account. Falling back to demo SMTP config.');
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: {
        user: process.env.ETHEREAL_USER || 'demo@ethereal.email',
        pass: process.env.ETHEREAL_PASS || 'demo123',
      },
    });
  }
}

async function checkRedis() {
  try {
    await redisConnection.ping();
    return true;
  } catch {
    return false;
  }
}

async function processEmail(emailId) {
  if (!isDatabaseReady()) {
    return;
  }

  const { rows } = await pool.query('SELECT * FROM emails WHERE id = $1', [emailId]);
  const row = rows[0];
  if (!row) return;

  await pool.query(`UPDATE emails SET status = 'Processing' WHERE id = $1`, [emailId]);

  if (!transporter) {
    await initTransporter();
  }

  try {
    const fromAddress = process.env.SMTP_FROM || process.env.MAIL_FROM || row.from_email;

    const info = await transporter.sendMail({
      from: fromAddress,
      to: row.to_email,
      subject: row.subject,
      text: row.body,
    });

    await pool.query(`
      UPDATE emails
      SET status = 'Sent', sent_at = $1, message_id = $2, error = NULL
      WHERE id = $3
    `, [new Date().toISOString().slice(0, 19).replace('T', ' '), info.messageId || null, emailId]);

    console.log(`Email sent: ${emailId} => ${info.messageId}`);
  } catch (error) {
    await pool.query(`
      UPDATE emails
      SET status = 'Failed', error = $1, sent_at = NULL
      WHERE id = $2
    `, [error.message || 'Unknown error', emailId]);
    console.error(`Failed email ${emailId}: ${error.message}`);
  }
}

async function runLocalPollingLoop() {
  console.log('Worker running in local queue fallback mode');
  setInterval(async () => {
    if (!isDatabaseReady()) {
      return;
    }

    try {
      const { rows } = await pool.query(`
        SELECT * FROM emails
        WHERE status = 'Scheduled' AND scheduled_at <= $1
        ORDER BY scheduled_at ASC
        LIMIT 20
      `, [new Date().toISOString().slice(0, 19).replace('T', ' ')]);

      for (const row of rows) {
        await processEmail(row.id);
      }
    } catch (error) {
      console.warn('Database polling skipped because PostgreSQL is unavailable:', error.message);
    }
  }, 3000);
}

async function startBullMQWorker() {
  const worker = new Worker(
    'email-scheduler',
    async (job) => {
      const { emailId } = job.data;
      await processEmail(emailId);
    },
    {
      connection: redisConnection,
      concurrency: Number(process.env.WORKER_CONCURRENCY || 2),
    }
  );

  worker.on('completed', (job) => {
    console.log(`Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`Job ${job?.id} failed: ${err.message}`);
  });

  console.log('Worker started for email-scheduler with Redis/BullMQ');

  process.on('SIGINT', async () => {
    await worker.close();
    await redisConnection.quit();
    await pool.end();
    process.exit(0);
  });
}

const databaseReady = await ensureDatabaseSchema();
if (!databaseReady) {
  console.warn('Worker started in degraded mode without PostgreSQL persistence.');
}
await initTransporter();
const hasRedis = await checkRedis();
if (hasRedis) {
  await startBullMQWorker();
} else {
  await runLocalPollingLoop();
}
