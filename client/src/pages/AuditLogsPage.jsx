import { useState, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  Webhook,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Shield,
  Activity,
  X
} from 'lucide-react';
import api from '../api/axios';
import Spinner from '../components/Spinner';

// Color-code each action type
const ACTION_COLORS = {
  'user.register': '#10e0b6',
  'user.login': '#7c6cf6',
  'user.update_profile': '#7c6cf6',
  'user.change_password': '#ffb84d',
  'business.create': '#10e0b6',
  'business.update': '#ffb84d',
  'business.delete': '#ff5271',
  'business.update_settings': '#7c6cf6',
  'business.google_connect': '#10e0b6',
  'business.google_disconnect': '#ff5271',
  'business.sync_reviews': '#10e0b6',
  'review.create': '#10e0b6',
  'review.generate_reply': '#7c6cf6',
  'review.bulk_generate': '#7c6cf6',
  'review.edit_reply': '#ffb84d',
  'review.approve_reply': '#10e0b6',
  'review.send_reply': '#10e0b6',
  'review.delete': '#ff5271'
};

const AuditLogsPage = () => {
  const [tab, setTab] = useState('audit'); // 'audit' | 'webhooks'

  // Audit Logs
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});

  // Webhook Events
  const [webhooks, setWebhooks] = useState([]);
  const [loadingWebhooks, setLoadingWebhooks] = useState(false);
  const [webhookPage, setWebhookPage] = useState(1);
  const [webhookPagination, setWebhookPagination] = useState({});
  const [selectedPayload, setSelectedPayload] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/audit-logs?page=${page}&limit=20`);
      setLogs(res.data.data || []);
      setPagination(res.data.pagination || {});
    } catch {
      // Handled silently
    } finally {
      setLoading(false);
    }
  }, [page]);

  const fetchWebhooks = useCallback(async () => {
    setLoadingWebhooks(true);
    try {
      const res = await api.get(`/audit-logs/webhooks?page=${webhookPage}&limit=20`);
      setWebhooks(res.data.data || []);
      setWebhookPagination(res.data.pagination || {});
    } catch {
      // Handled silently
    } finally {
      setLoadingWebhooks(false);
    }
  }, [webhookPage]);

  useEffect(() => {
    if (tab === 'audit') fetchLogs();
    else fetchWebhooks();
  }, [tab, fetchLogs, fetchWebhooks]);

  return (
    <div className="audit-logs-page">
      <div className="page-header">
        <div>
          <h2>System Activity & Audit Trail</h2>
          <p>Real-time immutable log of security events, user operations, and dispatched webhooks</p>
        </div>

        {/* Tab switch */}
        <div className="tab-group">
          <button
            className={`tab-btn ${tab === 'audit' ? 'active' : ''}`}
            onClick={() => { setTab('audit'); setPage(1); }}
          >
            <ClipboardList size={15} />
            Audit Logs
            {pagination.total > 0 && <span className="tab-badge">{pagination.total}</span>}
          </button>
          <button
            className={`tab-btn ${tab === 'webhooks' ? 'active' : ''}`}
            onClick={() => { setTab('webhooks'); setWebhookPage(1); }}
          >
            <Webhook size={15} />
            Webhook Events
            {webhookPagination.total > 0 && <span className="tab-badge">{webhookPagination.total}</span>}
          </button>
        </div>
      </div>

      {tab === 'audit' ? (
        <div className="card">
          <div className="card-header" style={{ marginBottom: 16 }}>
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={16} color="var(--color-primary)" />
              Security & Action Records
            </span>
            <button className="btn btn-secondary btn-sm" onClick={fetchLogs} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'spin-icon' : ''} />
              Refresh
            </button>
          </div>

          {loading ? (
            <Spinner />
          ) : logs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <ClipboardList size={38} />
              </div>
              <h3>No audit records found</h3>
              <p>User registrations, logins, reviews, and business operations will be recorded here automatically.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>User</th>
                    <th>IP Address</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map(log => {
                    const actionColor = ACTION_COLORS[log.action] || 'var(--color-text-muted)';
                    return (
                      <tr key={log._id}>
                        <td>
                          <span
                            className="code-pill"
                            style={{
                              background: `${actionColor}18`,
                              color: actionColor,
                              border: `1px solid ${actionColor}33`
                            }}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                          {log.resource || '—'}
                        </td>
                        <td style={{ fontSize: 13, fontWeight: 500 }}>
                          {log.userId?.name || log.userId?.email || 'System / Anonymous'}
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--color-text-muted)', fontFamily: 'monospace' }}>
                          {log.ipAddress || '—'}
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {new Date(log.timestamp || log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {pagination.pages > 1 && (
                <div className="pagination">
                  <button disabled={page === 1} onClick={() => setPage(p => p - 1)}>
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="pagination-info">
                    Page {page} of {pagination.pages} ({pagination.total} records)
                  </span>
                  <button disabled={page === pagination.pages} onClick={() => setPage(p => p + 1)}>
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-header" style={{ marginBottom: 16 }}>
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={16} color="var(--color-accent)" />
              Dispatched Webhook Payloads
            </span>
            <button className="btn btn-secondary btn-sm" onClick={fetchWebhooks} disabled={loadingWebhooks}>
              <RefreshCw size={13} className={loadingWebhooks ? 'spin-icon' : ''} />
              Refresh
            </button>
          </div>

          {loadingWebhooks ? (
            <Spinner />
          ) : webhooks.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Webhook size={38} />
              </div>
              <h3>No webhook events yet</h3>
              <p>Events such as review creation, approvals, and replies are dispatched as webhook payloads here.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Event Type</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th>Attempts</th>
                    <th>Received At</th>
                    <th>Payload</th>
                  </tr>
                </thead>
                <tbody>
                  {webhooks.map(ev => (
                    <tr key={ev._id}>
                      <td>
                        <span
                          className="code-pill"
                          style={{
                            background: 'rgba(124,108,246,0.15)',
                            color: 'var(--color-primary)',
                            border: '1px solid rgba(124,108,246,0.3)'
                          }}
                        >
                          {ev.eventType}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{ev.source}</span>
                      </td>
                      <td>
                        <span className={`badge badge-${ev.status === 'processed' ? 'approved' : 'pending'}`}>
                          {ev.status}
                        </span>
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{ev.attempts}</td>
                      <td style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {new Date(ev.receivedAt || ev.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 10px' }}
                          onClick={() => setSelectedPayload(ev.payload)}
                        >
                          <Eye size={12} /> View Payload
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {webhookPagination.pages > 1 && (
                <div className="pagination">
                  <button disabled={webhookPage === 1} onClick={() => setWebhookPage(p => p - 1)}>
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="pagination-info">
                    Page {webhookPage} of {webhookPagination.pages} ({webhookPagination.total} events)
                  </span>
                  <button disabled={webhookPage === webhookPagination.pages} onClick={() => setWebhookPage(p => p + 1)}>
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Payload Viewer Modal */}
      {selectedPayload && (
        <div className="modal-overlay" onClick={() => setSelectedPayload(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3 className="modal-title">Webhook Payload Details</h3>
              <button className="modal-close" onClick={() => setSelectedPayload(null)}>
                <X size={16} />
              </button>
            </div>
            <pre className="payload-viewer">
              {JSON.stringify(selectedPayload, null, 2)}
            </pre>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setSelectedPayload(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditLogsPage;
