import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Building2,
  Star,
  Clock,
  Zap,
  RefreshCw,
  ArrowRight,
  Bot,
  Sparkles,
  Plus,
  Smile,
  Meh,
  Frown,
  Sliders
} from 'lucide-react';
import api from '../api/axios';
import { subscribeToRealtime } from '../api/realtime';
import { useAuth } from '../context/AuthContext';
import Spinner from '../components/Spinner';

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [recentReviews, setRecentReviews] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncingBizId, setSyncingBizId] = useState(null);
  const [disconnectingId, setDisconnectingId] = useState(null);
  const [googleAccountConnected, setGoogleAccountConnected] = useState(false);

  const fetchDashboard = async () => {
    try {
      const [bizRes, revRes, overviewRes] = await Promise.all([
        api.get('/businesses?limit=5').catch(() => ({ data: { data: [] } })),
        api.get('/reviews?limit=5').catch(() => ({ data: { data: [] } })),
        api.get('/analytics/overview/all').catch(() => ({ data: { data: null } }))
      ]);

      const bizList = bizRes.data?.data || [];
      const revList = revRes.data?.data || [];
      const ov = overviewRes.data?.data;

      setBusinesses(bizList);
      setGoogleAccountConnected(Boolean(bizRes.data?.googleAccountConnected));
      setRecentReviews(revList);

      setStats({
        totalBusinesses: ov?.totalBusinesses ?? (bizRes.data?.pagination?.total || bizList.length),
        totalReviews: ov?.totalReviews ?? (revRes.data?.pagination?.total || revList.length),
        pending: ov?.pendingCount ?? revList.filter(r => r.replyStatus === 'pending').length,
        approved: ov?.approvedCount ?? revList.filter(r => ['approved', 'sent'].includes(r.replyStatus)).length,
        avgRating: ov?.avgRating ?? 0,
        replyRate: ov?.replyRate ?? 0,
        positiveCount: ov?.positiveCount ?? 0,
        neutralCount: ov?.neutralCount ?? 0,
        negativeCount: ov?.negativeCount ?? 0
      });
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => subscribeToRealtime((eventType) => {
    if (eventType === 'review.created' || eventType === 'reviews.synced') fetchDashboard();
  }), []);

  const handleQuickGenerate = async (reviewId) => {
    setGeneratingId(reviewId);
    try {
      const res = await api.post(`/reviews/${reviewId}/generate-reply`);
      toast.success(res.data.message || 'AI reply generated!');
      fetchDashboard();
    } catch {
      toast.error('Failed to generate AI reply');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleQuickSync = async () => {
    if (businesses.length === 0) {
      toast.error('Add a business profile first');
      return navigate('/businesses');
    }
    setSyncing(true);
    try {
      const res = await api.post(`/businesses/${businesses[0]._id}/sync-reviews`);
      toast.success(res.data.message || 'Synced new Google reviews!');
      fetchDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleBusinessSync = async (bizId) => {
    setSyncingBizId(bizId);
    try {
      const res = await api.post(`/businesses/${bizId}/sync-reviews`);
      toast.success(res.data.message || 'Synced new Google reviews!');
      fetchDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Synchronization failed');
      fetchDashboard();
    } finally {
      setSyncingBizId(null);
    }
  };

  const handleBusinessDisconnect = async (biz) => {
    setDisconnectingId(biz._id);
    try {
      const res = await api.post(`/businesses/${biz._id}/google-disconnect`);
      toast.success(res.data.message || 'Google Business Profile disconnected.');
      fetchDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to disconnect Google Business Profile');
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleConnectGoogle = () => {
    navigate('/businesses');
  };

  if (loading) return <Spinner />;

  const STAT_CARDS = [
    { label: 'Active Businesses', value: stats?.totalBusinesses ?? 0, icon: Building2, color: 'var(--color-primary)', bg: 'rgba(124,108,246,0.12)' },
    { label: 'Total Reviews', value: stats?.totalReviews ?? 0, icon: Star, color: 'var(--color-warning)', bg: 'rgba(255,184,77,0.12)' },
    { label: 'Pending Replies', value: stats?.pending ?? 0, icon: Clock, color: 'var(--color-danger)', bg: 'rgba(255,82,113,0.12)' },
    { label: 'Response Rate', value: `${stats?.replyRate ?? 0}%`, icon: Zap, color: 'var(--color-accent)', bg: 'rgba(16,224,182,0.12)' },
  ];

  const totalReviews = stats?.totalReviews || 0;
  const posPct = totalReviews > 0 ? Math.round((stats.positiveCount / totalReviews) * 100) : 0;
  const neuPct = totalReviews > 0 ? Math.round((stats.neutralCount / totalReviews) * 100) : 0;
  const negPct = totalReviews > 0 ? Math.round((stats.negativeCount / totalReviews) * 100) : 0;

  return (
    <div className="dashboard-container">
      {/* Welcome Banner */}
      <div className="welcome-banner card">
        <div className="welcome-banner-content">
          <div className="welcome-badge">
            <Sparkles size={13} />
            <span>AI Operations Ready</span>
          </div>
          <h2>Welcome back, {user?.name || 'ReviewPilot User'}!</h2>
          <p>
            ReviewPilot is continuously analyzing customer feedback and preparing high-impact AI responses.
          </p>
        </div>
        <div className="welcome-banner-actions">
          <button
            className="btn btn-secondary"
            onClick={() => navigate('/businesses?addLocation=1')}
          >
            <Plus size={15} /> Add Business Profile
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleQuickSync}
            disabled={syncing || businesses.length === 0}
          >
            <RefreshCw size={15} className={syncing ? 'spin-icon' : ''} />
            {syncing ? 'Syncing...' : 'Sync from Google'}
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/reviews')}>
            <Star size={15} />
            View All Reviews
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stats-grid">
        {STAT_CARDS.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="stat-card">
              <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
                <Icon size={22} />
              </div>
              <div className="stat-info">
                <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sentiment Overview Bar */}
      {totalReviews > 0 && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div className="card-header" style={{ marginBottom: 14 }}>
            <span className="card-title">Customer Sentiment Breakdown</span>
            <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
              Average Rating: <strong style={{ color: 'var(--color-warning)' }}>★ {stats?.avgRating || '—'}</strong> / 5.0
            </span>
          </div>

          <div className="sentiment-bar-track">
            <div style={{ width: `${posPct}%`, background: 'var(--color-positive)' }} title={`Positive: ${posPct}%`} />
            <div style={{ width: `${neuPct}%`, background: 'var(--color-neutral)' }} title={`Neutral: ${neuPct}%`} />
            <div style={{ width: `${negPct}%`, background: 'var(--color-negative)' }} title={`Negative: ${negPct}%`} />
          </div>

          <div className="sentiment-stats-row">
            <div className="sentiment-stat-col">
              <span className="sentiment-stat-val positive">
                <Smile size={16} /> {posPct}%
              </span>
              <div className="sentiment-stat-lbl">Positive ({stats?.positiveCount})</div>
            </div>
            <div className="sentiment-stat-col">
              <span className="sentiment-stat-val neutral">
                <Meh size={16} /> {neuPct}%
              </span>
              <div className="sentiment-stat-lbl">Neutral ({stats?.neutralCount})</div>
            </div>
            <div className="sentiment-stat-col">
              <span className="sentiment-stat-val negative">
                <Frown size={16} /> {negPct}%
              </span>
              <div className="sentiment-stat-lbl">Negative ({stats?.negativeCount})</div>
            </div>
          </div>
        </div>
      )}

      {/* Two Column Grid */}
      <div className="dashboard-grid-2">
        {/* Recent Reviews Card */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Customer Reviews</span>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/reviews')}>
              View all <ArrowRight size={13} />
            </button>
          </div>
          {recentReviews.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Star size={36} />
              </div>
              <h3>No reviews yet</h3>
              <p>Sync your Google Business Profile to import real reviews.</p>
              <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={handleQuickSync}>
                <RefreshCw size={14} /> Sync Google Reviews
              </button>
            </div>
          ) : (
            <div className="list-group">
              {recentReviews.map(review => (
                <div key={review._id} className="list-item">
                  <div style={{ maxWidth: '68%' }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-text)' }}>
                      {review.authorName}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-warning)', marginTop: 2 }}>
                      {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                    </div>
                    {review.comment && (
                      <div className="list-item-comment">
                        {review.comment}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={`badge badge-${review.replyStatus}`}>{review.replyStatus}</span>
                    {review.replyStatus === 'pending' && (
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: 12, padding: '4px 10px' }}
                        onClick={() => handleQuickGenerate(review._id)}
                        disabled={generatingId === review._id}
                      >
                        <Bot size={13} />
                        {generatingId === review._id ? 'Generating...' : 'Reply'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Connected Businesses Card */}
        <div className="card">
          <div className="card-header">
            <div>
              <span className="card-title">Google Business Profile Connections</span>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                Account Status:{' '}
                <strong style={{ color: googleAccountConnected ? 'var(--color-positive)' : 'var(--color-warning)' }}>
                  {googleAccountConnected ? 'Connected' : 'Not Connected'}
                </strong>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {!googleAccountConnected && (
                <button className="btn btn-primary btn-sm" onClick={handleConnectGoogle}>
                  Fetch Reviews
                </button>
              )}
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/businesses')}>
                Manage <ArrowRight size={13} />
              </button>
            </div>
          </div>
          {businesses.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Building2 size={36} />
              </div>
              <h3>No businesses connected</h3>
              <p>Connect your Google Business Profile to import a location, monitor reviews, and draft replies.</p>
              <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={() => navigate('/businesses')}>
                <Plus size={14} /> Connect Business Profile
              </button>
            </div>
          ) : (
            <div className="list-group">
              {businesses.map(biz => {
                const isConnected = Boolean(biz.googleConnected);
                const lastSynced = biz.googleLastSyncedAt
                  ? new Date(biz.googleLastSyncedAt).toLocaleString()
                  : 'Never synced';
                return (
                  <div key={biz._id} className="list-item" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-text)' }}>
                          {biz.businessName}
                        </span>
                        <span
                          className={`badge ${isConnected ? 'badge-approved' : 'badge-pending'}`}
                          style={{ fontSize: 11 }}
                        >
                          {isConnected ? 'Connected' : 'Not Connected'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                        Location: {biz.googleLocationTitle || biz.googleLocationName || 'Not linked'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
                        Last Sync: {lastSynced}
                        {biz.googleSyncStatus === 'error' && biz.googleLastSyncError && (
                          <span style={{ color: 'var(--color-danger)', marginLeft: 8 }}>
                            (Sync error: {biz.googleLastSyncError})
                          </span>
                        )}
                      </div>
                      {biz.reviewStats && (
                        <div style={{ fontSize: 11, color: 'var(--color-warning)', marginTop: 2 }}>
                          ★ {biz.reviewStats.avgRating || '—'} ({biz.reviewStats.totalReviews} reviews)
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      {isConnected ? (
                        <>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '4px 8px' }}
                            onClick={() => handleBusinessSync(biz._id)}
                            disabled={syncingBizId === biz._id}
                          >
                            <RefreshCw size={12} className={syncingBizId === biz._id ? 'spin-icon' : ''} />
                            {syncingBizId === biz._id ? 'Syncing...' : 'Sync'}
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '4px 8px', color: 'var(--color-danger)' }}
                            onClick={() => handleBusinessDisconnect(biz)}
                            disabled={disconnectingId === biz._id}
                          >
                            {disconnectingId === biz._id ? 'Disconnecting...' : 'Disconnect'}
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          onClick={handleConnectGoogle}
                        >
                          Connect
                        </button>
                      )}
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() => navigate('/businesses')}
                      >
                        <Sliders size={12} /> Manage
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
