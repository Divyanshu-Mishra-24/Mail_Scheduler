import { useEffect, useState } from 'react';
import { filterEmailsByStatus } from './emailUtils';

const initialForm = {
  from: 'noreply@demo.test',
  to: 'user@example.com',
  subject: 'Demo scheduled email',
  body: 'Hello from the scheduled email prototype.',
  scheduledAt: '',
};

function formatDate(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? dateValue : date.toLocaleString();
}

async function readApiResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const body = await response.text();
  let data = {};

  if (body && contentType.includes('application/json')) {
    try {
      data = JSON.parse(body);
    } catch {
      throw new Error(`Server returned invalid JSON (${response.status})`);
    }
  } else if (body) {
    throw new Error(`Server returned a non-JSON response (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

export default function App() {
  const [emails, setEmails] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [queueSummary, setQueueSummary] = useState({ scheduled: 0, processing: 0, sent: 0, failed: 0 });
  const [queueMode, setQueueMode] = useState('local');
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  async function fetchEmails() {
    setLoading(true);
    setError('');
    try {
      const endpoint = search
        ? `/api/emails/search?q=${encodeURIComponent(search)}`
        : '/api/emails';

      const response = await fetch(endpoint);
      const data = await readApiResponse(response);
      const rows = data.emails || [];
      setEmails(filterEmailsByStatus(rows, statusFilter));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function fetchQueueSummary() {
    try {
      const response = await fetch('/api/admin/queues');
      const data = await readApiResponse(response);
      setQueueSummary(data.summary || { scheduled: 0, processing: 0, sent: 0, failed: 0 });
      setQueueMode(data.mode || 'local');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    fetchEmails();
    fetchQueueSummary();
  }, [search, statusFilter]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSending(true);
    setError('');

    try {
      const payload = {
        ...form,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
      };

      const response = await fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      await readApiResponse(response);
      setForm(initialForm);
      await fetchEmails();
      await fetchQueueSummary();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSending(false);
    }
  }

  async function handleDelete(id) {
    try {
      const response = await fetch(`/api/emails/${id}`, { method: 'DELETE' });
      await readApiResponse(response);
      await fetchEmails();
      await fetchQueueSummary();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Scheduled Email System</p>
          <h1>Delivery Dashboard</h1>
        </div>
        <div className="header-actions">
          <div className="status-pill">Mode: {queueMode}</div>
          <div className="status-pill secondary">Queue ready</div>
        </div>
      </header>

      <section className="summary-row">
        <div className="summary-card"><span>Scheduled</span><strong>{queueSummary.scheduled}</strong></div>
        <div className="summary-card"><span>Processing</span><strong>{queueSummary.processing}</strong></div>
        <div className="summary-card"><span>Sent</span><strong>{queueSummary.sent}</strong></div>
        <div className="summary-card"><span>Failed</span><strong>{queueSummary.failed}</strong></div>
      </section>

      <main className="layout-grid">
        <section className="panel form-panel">
          <h2>Schedule Email</h2>
          <form onSubmit={handleSubmit} className="email-form">
            <label>
              From
              <input
                value={form.from}
                onChange={(e) => setForm({ ...form, from: e.target.value })}
                required
              />
            </label>
            <label>
              To
              <input
                value={form.to}
                onChange={(e) => setForm({ ...form, to: e.target.value })}
                required
              />
            </label>
            <label>
              Subject
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
              />
            </label>
            <label>
              Scheduled time
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                required
              />
            </label>
            <label>
              Message
              <textarea
                rows="5"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                required
              />
            </label>
            <button type="submit" disabled={isSending}>
              {isSending ? 'Scheduling...' : 'Schedule Email'}
            </button>
          </form>
        </section>

        <section className="panel list-panel">
          <div className="list-header">
            <h2>Scheduled Emails</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email or subject"
            />
          </div>

          <div className="filter-row">
            {['all', 'scheduled', 'processing', 'sent', 'failed'].map((option) => (
              <button
                key={option}
                type="button"
                className={`filter-btn ${statusFilter === option ? 'active' : ''}`}
                onClick={() => setStatusFilter(option)}
              >
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>

          {error && <div className="error-box">{error}</div>}

          {loading ? (
            <div className="empty-state">Loading emails...</div>
          ) : emails.length === 0 ? (
            <div className="empty-state">No emails found.</div>
          ) : (
            <div className="email-list">
              {emails.map((email) => (
                <article key={email.id} className="email-card">
                  <div className="card-topline">
                    <span className={`badge ${email.status}`}>{email.status}</span>
                    <button className="delete-btn" onClick={() => handleDelete(email.id)}>
                      Delete
                    </button>
                  </div>
                  <h3>{email.subject}</h3>
                  <p>
                    <strong>From:</strong> {email.from}
                  </p>
                  <p>
                    <strong>To:</strong> {email.to}
                  </p>
                  <p>
                    <strong>Scheduled:</strong> {formatDate(email.scheduledAt)}
                  </p>
                  <p>
                    <strong>Created:</strong> {formatDate(email.createdAt)}
                  </p>
                  <p className="body-preview">{email.body}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
