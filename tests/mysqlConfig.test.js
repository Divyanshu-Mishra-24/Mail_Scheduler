import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDatabaseConfig, ensureDatabaseSchema } from '../server/db.js';

test('buildDatabaseConfig reads PostgreSQL environment settings', () => {
  const previousEnv = { ...process.env };

  process.env.PGHOST = 'localhost';
  process.env.PGPORT = '5432';
  process.env.PGUSER = 'app_user';
  process.env.PGPASSWORD = 'secret';
  process.env.PGDATABASE = 'scheduled_emails';

  const config = buildDatabaseConfig();

  assert.equal(config.host, 'localhost');
  assert.equal(config.port, 5432);
  assert.equal(config.user, 'app_user');
  assert.equal(config.password, 'secret');
  assert.equal(config.database, 'scheduled_emails');

  process.env = previousEnv;
});

test('ensureDatabaseSchema does not crash when PostgreSQL is unavailable', async () => {
  await assert.doesNotReject(async () => {
    await ensureDatabaseSchema();
  });
});
