import test from 'node:test';
import assert from 'node:assert/strict';

import { filterEmailsByStatus } from '../src/emailUtils.js';

test('filterEmailsByStatus keeps matching Sent rows and ignores case', () => {
  const rows = [
    { id: '1', status: 'Scheduled' },
    { id: '2', status: 'Sent' },
    { id: '3', status: 'failed' },
    { id: '4', status: 'Processing' },
  ];

  assert.deepEqual(filterEmailsByStatus(rows, 'sent'), [{ id: '2', status: 'Sent' }]);
  assert.deepEqual(filterEmailsByStatus(rows, 'all'), rows);
});
