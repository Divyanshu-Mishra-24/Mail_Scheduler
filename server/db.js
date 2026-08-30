import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

export let databaseReady = false;
export let databaseError = null;

export function buildDatabaseConfig() {
  return {
    connectionString: process.env.DATABASE_URL || undefined,
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || 'scheduled_emails',
    max: Number(process.env.PG_CONNECTION_LIMIT || 10),
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  };
}

export const pool = new pg.Pool(buildDatabaseConfig());

export function isDatabaseReady() {
  return databaseReady;
}

export async function ensureDatabaseSchema() {
  try {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS emails (
          id VARCHAR(100) PRIMARY KEY,
          from_email VARCHAR(255) NOT NULL,
          to_email VARCHAR(255) NOT NULL,
          subject VARCHAR(255) NOT NULL,
          body TEXT NOT NULL,
          scheduled_at TIMESTAMP NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'Scheduled',
          created_at TIMESTAMP NOT NULL,
          sent_at TIMESTAMP NULL,
          message_id VARCHAR(255) NULL,
          error TEXT NULL,
          CONSTRAINT emails_status_check CHECK (status IN ('Scheduled', 'Processing', 'Sent', 'Failed'))
        );
        CREATE INDEX IF NOT EXISTS idx_emails_status ON emails (status);
        CREATE INDEX IF NOT EXISTS idx_emails_scheduled_at ON emails (scheduled_at);
      `);
    databaseReady = true;
    databaseError = null;
    return true;
  } catch (error) {
    databaseReady = false;
    databaseError = error;
    console.warn('PostgreSQL is unavailable; continuing in local-only mode.', error.message);
    return false;
  }
}

export async function closeDatabase() {
  await pool.end();
}
