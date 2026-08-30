import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { createBullBoard } from '@bull-board/api';
import { ExpressAdapter } from '@bull-board/express';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ensureDatabaseSchema, pool, isDatabaseReady } from './db.js';
import { normalizeEmailRecord, buildSearchTerm } from './searchService.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3001);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distPath = path.join(projectRoot, 'dist');
const queueAdapter = new ExpressAdapter();
queueAdapter.setBasePath('/admin/queues');

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});
redisConnection.on('error', () => {});

let queueRuntime = { mode: 'local', jobs: new Map() };

function requireDatabase(res) {
  if (!isDatabaseReady()) {
    res.status(503).json({
      error: 'PostgreSQL is unavailable. Start PostgreSQL to enable scheduling persistence.',
    });
    return false;
  }
  return true;
}

async function initQueueRuntime() {
  try {
    await redisConnection.ping();
    const emailQueue = new Queue('email-scheduler', { connection: redisConnection });
    queueRuntime = { mode: 'redis', queue: emailQueue, jobs: new Map() };
    console.log('Queue mode: Redis/BullMQ');
    const { addQueue } = createBullBoard({
      queues: [new BullMQAdapter(emailQueue)],
      serverAdapter: queueAdapter,
    });
    app.use('/admin/queues', queueAdapter.getRouter());
    app.use('/admin/queues-api', addQueue);
  } catch (error) {
    console.log('Redis unavailable; using local queue fallback');
    queueRuntime = { mode: 'local', jobs: new Map() };
  }
}

await ensureDatabaseSchema();

app.use(cors());
app.use(express.json());

app.use(express.static(distPath));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    message: 'Scheduled email API is running',
    queueMode: queueRuntime.mode,
    database: isDatabaseReady() ? 'ready' : 'unavailable',
  });
});

app.get('/api/admin/queues', async (req, res) => {
  if (!requireDatabase(res)) return;

  const { rows: counts } = await pool.query(`
    SELECT status, COUNT(*) as count FROM emails GROUP BY status
  `);

  const summary = {
    scheduled: 0,
    processing: 0,
    sent: 0,
    failed: 0,
  };

  for (const row of counts) {
    const normalized = String(row.status || '').toLowerCase();
    if (normalized === 'scheduled') summary.scheduled = Number(row.count || 0);
    if (normalized === 'processing') summary.processing = Number(row.count || 0);
    if (normalized === 'sent') summary.sent = Number(row.count || 0);
    if (normalized === 'failed') summary.failed = Number(row.count || 0);
  }

  if (queueRuntime.mode === 'redis') {
    return res.json({ mode: 'redis', queue: 'email-scheduler', summary });
  }

  return res.json({ mode: 'local', queue: Array.from(queueRuntime.jobs.values()), summary });
});

app.get('/api/emails', async (req, res) => {
  if (!requireDatabase(res)) return;

  const search = buildSearchTerm(req.query.search || '');

  const query = search
    ? `SELECT * FROM emails WHERE LOWER(subject) LIKE LOWER($1) OR LOWER(from_email) LIKE LOWER($2) OR LOWER(to_email) LIKE LOWER($3) OR LOWER(body) LIKE LOWER($4) ORDER BY scheduled_at DESC`
    : 'SELECT * FROM emails ORDER BY scheduled_at DESC';

  const params = search
    ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`]
    : [];

  const { rows } = await pool.query(query, params);
  res.json({ emails: rows.map(normalizeEmailRecord) });
});

app.get('/api/emails/search', async (req, res) => {
  if (!requireDatabase(res)) return;

  const q = buildSearchTerm(req.query.q || '');
  if (!q) {
    return res.json({ emails: [] });
  }

  const { rows } = await pool.query(`
    SELECT * FROM emails
     WHERE LOWER(subject) LIKE LOWER($1)
       OR LOWER(from_email) LIKE LOWER($2)
       OR LOWER(to_email) LIKE LOWER($3)
       OR LOWER(body) LIKE LOWER($4)
    ORDER BY scheduled_at DESC
  `, [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`]);

  res.json({ emails: rows.map(normalizeEmailRecord) });
});

app.get('/api/emails/:id', async (req, res) => {
  if (!requireDatabase(res)) return;

  const { rows } = await pool.query('SELECT * FROM emails WHERE id = $1', [req.params.id]);
  const row = rows[0];
  if (!row) return res.status(404).json({ error: 'Email not found' });
  res.json(normalizeEmailRecord(row));
});

app.post('/api/emails', async (req, res) => {
  if (!requireDatabase(res)) return;

  const { from, to, subject, body, scheduledAt } = req.body || {};

  if (!from || !to || !subject || !body || !scheduledAt) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const emailId = cryptoRandomId();
  const createdAt = new Date().toISOString();
  const scheduledDate = new Date(scheduledAt);

  if (Number.isNaN(scheduledDate.getTime())) {
    return res.status(400).json({ error: 'Invalid scheduledAt value' });
  }

  const row = {
    id: emailId,
    from_email: String(from),
    to_email: String(to),
    subject: String(subject),
    body: String(body),
    scheduled_at: scheduledDate.toISOString().slice(0, 19).replace('T', ' '),
    status: 'Scheduled',
    created_at: createdAt.slice(0, 19).replace('T', ' '),
    sent_at: null,
    message_id: null,
    error: null,
  };

  await pool.query(`
    INSERT INTO emails (id, from_email, to_email, subject, body, scheduled_at, status, created_at, sent_at, message_id, error)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  `, [row.id, row.from_email, row.to_email, row.subject, row.body, row.scheduled_at, row.status, row.created_at, row.sent_at, row.message_id, row.error]);

  if (queueRuntime.mode === 'redis' && queueRuntime.queue) {
    await queueRuntime.queue.add(
      'send-email',
      { emailId },
      {
        jobId: emailId,
        delay: Math.max(0, scheduledDate.getTime() - Date.now()),
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      }
    );
  } else {
    queueRuntime.jobs.set(emailId, {
      id: emailId,
      scheduledAt: scheduledDate.toISOString(),
      createdAt,
    });
  }

  res.status(201).json({
    message: 'Email scheduled successfully',
    email: {
      id: emailId,
      from: row.from_email,
      to: row.to_email,
      subject: row.subject,
      body: row.body,
      scheduledAt: row.scheduled_at,
      status: row.status,
      createdAt: row.created_at,
    },
  });
});

app.delete('/api/emails/:id', async (req, res) => {
  if (!requireDatabase(res)) return;

  const { id } = req.params;
  const { rows } = await pool.query('SELECT * FROM emails WHERE id = $1', [id]);
  const row = rows[0];

  if (!row) {
    return res.status(404).json({ error: 'Email not found' });
  }

  if (row.status === 'Sent') {
    return res.status(400).json({ error: 'Cannot delete already sent email' });
  }

  await pool.query('DELETE FROM emails WHERE id = $1', [id]);

  if (queueRuntime.mode === 'redis' && queueRuntime.queue) {
    await queueRuntime.queue.remove(id);
  } else {
    queueRuntime.jobs.delete(id);
  }

  res.json({ message: 'Email cancelled successfully' });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/admin/')) {
    return next();
  }

  res.sendFile(path.join(distPath, 'index.html'), (error) => {
    if (error) next();
  });
});

await initQueueRuntime();

const startServer = () => new Promise((resolve, reject) => {
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Web server running on port ${port}`);
    resolve(server);
  });

  server.on('error', (error) => {
    if (error && error.code === 'EADDRINUSE') {
      reject(error);
      return;
    }
    reject(error);
  });
});

const server = await startServer();

process.on('SIGINT', async () => {
  server.close();
  if (queueRuntime.mode === 'redis' && queueRuntime.queue) {
    await queueRuntime.queue.close();
  }
  try {
    await redisConnection.quit();
  } catch {
    // ignore missing redis instance
  }
  await pool.end();
  process.exit(0);
});

function cryptoRandomId() {
  return 'email_' + Date.now() + '_' + Math.random().toString(16).slice(2, 10);
}
