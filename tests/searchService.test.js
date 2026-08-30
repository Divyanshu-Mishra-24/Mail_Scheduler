import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeEmailRecord, buildSearchTerm } from '../server/searchService.js';

test('normalizeEmailRecord maps DB rows to API payload', () => {
  const row = {
    id: 'email_123',
    from_email: 'noreply@example.com',
    to_email: 'user@example.com',
    subject: 'Welcome',
    body: 'Hello there',
    scheduled_at: '2026-08-29T10:00:00.000Z',
    status: 'Scheduled',
    created_at: '2026-08-29T09:00:00.000Z',
    sent_at: null,
    message_id: 'abc',
    error: null,
  };

  assert.deepEqual(normalizeEmailRecord(row), {
    id: 'email_123',
    from: 'noreply@example.com',
    to: 'user@example.com',
    subject: 'Welcome',
    body: 'Hello there',
    scheduledAt: '2026-08-29T10:00:00.000Z',
    status: 'Scheduled',
    createdAt: '2026-08-29T09:00:00.000Z',
    sentAt: null,
    messageId: 'abc',
    error: null,
  });
});

test('buildSearchTerm trims and normalizes search input', () => {
  assert.equal(buildSearchTerm('  Hello World  '), 'hello world');
  assert.equal(buildSearchTerm('   '), '');
});
