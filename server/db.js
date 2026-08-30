import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export let databaseReady = false;
export let databaseError = null;

export function buildDatabaseConfig() {
  return {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || process.env.MYSQL_PASS || '',
    database: process.env.MYSQL_DATABASE || 'scheduled_emails',
    waitForConnections: true,
    connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
    queueLimit: 0,
    charset: 'utf8mb4',
  };
}

export const pool = mysql.createPool(buildDatabaseConfig());

export function isDatabaseReady() {
  return databaseReady;
}

export async function ensureDatabaseSchema() {
  try {
    const connection = await pool.getConnection();

    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS emails (
          id VARCHAR(100) PRIMARY KEY,
          from_email VARCHAR(255) NOT NULL,
          to_email VARCHAR(255) NOT NULL,
          subject VARCHAR(255) NOT NULL,
          body LONGTEXT NOT NULL,
          scheduled_at DATETIME NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'Scheduled',
          created_at DATETIME NOT NULL,
          sent_at DATETIME NULL,
          message_id VARCHAR(255) NULL,
          error TEXT NULL,
          INDEX idx_emails_status (status),
          INDEX idx_emails_scheduled_at (scheduled_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      databaseReady = true;
      databaseError = null;
      return true;
    } finally {
      connection.release();
    }
  } catch (error) {
    databaseReady = false;
    databaseError = error;
    console.warn('MySQL is unavailable; continuing in local-only mode.', error.message);
    return false;
  }
}

export async function closeDatabase() {
  await pool.end();
}
