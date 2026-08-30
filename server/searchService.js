export function normalizeEmailRecord(row) {
  return {
    id: row.id,
    from: row.from_email,
    to: row.to_email,
    subject: row.subject,
    body: row.body,
    scheduledAt: row.scheduled_at,
    status: row.status,
    createdAt: row.created_at,
    sentAt: row.sent_at,
    messageId: row.message_id,
    error: row.error,
  };
}

export function buildSearchTerm(rawValue) {
  const query = String(rawValue ?? '').trim().toLowerCase();
  return query.replace(/\s+/g, ' ');
}
