import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDatabaseConfig, ensureDatabaseSchema } from '../server/db.js';

test('buildDatabaseConfig reads MySQL environment settings', () => {
  const previousEnv = { ...process.env };

  process.env.MYSQL_HOST = 'localhost';
  process.env.MYSQL_PORT = '3306';
  process.env.MYSQL_USER = 'app_user';
  process.env.MYSQL_PASSWORD = 'secret';
  process.env.MYSQL_DATABASE = 'scheduled_emails';

  const config = buildDatabaseConfig();

  assert.equal(config.host, 'localhost');
  assert.equal(config.port, 3306);
  assert.equal(config.user, 'app_user');
  assert.equal(config.password, 'secret');
  assert.equal(config.database, 'scheduled_emails');

  process.env = previousEnv;
});

test('ensureDatabaseSchema does not crash when MySQL is unavailable', async () => {
  await assert.doesNotReject(async () => {
    await ensureDatabaseSchema();
  });
});
