export function filterEmailsByStatus(rows, statusFilter = 'all') {
  if (!Array.isArray(rows)) return [];

  const normalizedFilter = String(statusFilter || 'all').trim().toLowerCase();
  if (normalizedFilter === 'all') return rows;

  return rows.filter((email) => {
    const currentStatus = String(email?.status || '').trim().toLowerCase();
    return currentStatus === normalizedFilter;
  });
}
