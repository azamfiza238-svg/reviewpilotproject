import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { subscribeToRealtime } from '../api/realtime';
import Spinner from '../components/Spinner';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

const COLORS = ['#00d4aa', '#ffb740', '#ff4d6a', '#6c63ff'];

const AnalyticsPage = () => {
  const [businesses, setBusinesses] = useState([]);
  const [selectedBiz, setSelectedBiz] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    api.get('/businesses?limit=100').then(res => {
      const list = res.data.data || [];
      setBusinesses(list);
      if (list.length > 0) setSelectedBiz(list[0]._id);
    });
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!selectedBiz) return;
    setLoading(true);
    try {
      const res = await api.get(`/analytics/${selectedBiz}`);
      setAnalytics(res.data.data);
    } catch {
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  }, [selectedBiz]);

  useEffect(() => {
    if (!selectedBiz) return;
    loadAnalytics();
  }, [selectedBiz, loadAnalytics]);

  useEffect(() => subscribeToRealtime((eventType) => {
    if (eventType === 'review.created' || eventType === 'reviews.synced') loadAnalytics();
  }), [loadAnalytics]);

  const handleRefresh = async () => {
    if (!selectedBiz) return;
    setRefreshing(true);
    try {
      await api.post(`/analytics/${selectedBiz}/refresh`);
      const updated = await api.get(`/analytics/${selectedBiz}`);
      setAnalytics(updated.data.data);
      toast.success('Analytics refreshed!');
    } catch {
      toast.error('Failed to refresh analytics');
    } finally {
      setRefreshing(false);
    }
  };

  const current = analytics?.current;

  const pieData = current ? [
    { name: 'Positive', value: current.positiveCount || 0 },
    { name: 'Neutral', value: current.neutralCount || 0 },
    { name: 'Negative', value: current.negativeCount || 0 },
  ] : [];

  const barData = current ? [
    { name: 'Total', value: current.totalReviews || 0 },
    { name: 'Replied', value: current.repliedCount || 0 },
    { name: 'Pending', value: current.pendingCount || 0 },
  ] : [];

  const ratingDistData = current?.ratingDistribution ? [
    { star: '5 ★', count: current.ratingDistribution[5] || 0 },
    { star: '4 ★', count: current.ratingDistribution[4] || 0 },
    { star: '3 ★', count: current.ratingDistribution[3] || 0 },
    { star: '2 ★', count: current.ratingDistribution[2] || 0 },
    { star: '1 ★', count: current.ratingDistribution[1] || 0 },
  ] : [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Analytics & Performance</h2>
          <p>Real-time review metrics, AI performance logs, and customer sentiment trends</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <select
            className="form-control"
            style={{ minWidth: 200 }}
            value={selectedBiz}
            onChange={e => setSelectedBiz(e.target.value)}
          >
            <option value="">Select a business</option>
            {businesses.map(b => <option key={b._id} value={b._id}>{b.businessName}</option>)}
          </select>
          <button className="btn btn-primary" onClick={handleRefresh} disabled={refreshing || !selectedBiz}>
            {refreshing ? '⏳' : '🔄'} Refresh
          </button>
        </div>
      </div>

      {!selectedBiz ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">📊</div>
            <h3>Select a business</h3>
            <p>Choose a business profile above to view its analytics and AI statistics.</p>
          </div>
        </div>
      ) : loading ? <Spinner /> : !current ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">📊</div>
            <h3>No analytics yet</h3>
            <p>Click Refresh to generate your first analytics snapshot.</p>
            <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? 'Generating...' : '🔄 Generate Analytics'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(108,99,255,0.12)', color: '#6c63ff' }}>⭐</div>
              <div className="stat-info">
                <div className="stat-value">{current.totalReviews}</div>
                <div className="stat-label">Total Reviews</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(255,183,64,0.12)', color: '#ffb740' }}>📈</div>
              <div className="stat-info">
                <div className="stat-value">{current.averageRating?.toFixed(1)}</div>
                <div className="stat-label">Avg. Rating (out of 5)</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(0,212,170,0.12)', color: '#00d4aa' }}>😊</div>
              <div className="stat-info">
                <div className="stat-value">{current.sentimentScore}%</div>
                <div className="stat-label">Sentiment Score</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(0,212,170,0.12)', color: '#00d4aa' }}>⚡</div>
              <div className="stat-info">
                <div className="stat-value">{current.responseRate ?? 0}%</div>
                <div className="stat-label">Reply Rate</div>
              </div>
            </div>
          </div>

          {/* AI Metrics Card */}
          <div className="card" style={{ marginBottom: 20, background: 'var(--color-surface2)' }}>
            <div className="card-header" style={{ marginBottom: 8 }}>
              <span className="card-title">🤖 AI Assistant Performance</span>
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Powered by Google Gemini</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, textAlign: 'center' }}>
              <div style={{ background: 'var(--color-surface)', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-primary)' }}>
                  {current.aiStats?.totalGenerations ?? 0}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>AI Drafts Generated</div>
              </div>
              <div style={{ background: 'var(--color-surface)', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-accent)' }}>
                  {current.aiStats?.avgDurationMs ? `${current.aiStats.avgDurationMs}ms` : '—'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>Avg. Generation Speed</div>
              </div>
              <div style={{ background: 'var(--color-surface)', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-warning)' }}>
                  {current.aiStats?.totalTokens ?? 0}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>Total Tokens Processed</div>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, marginBottom: 20 }}>
            {/* Star Rating Distribution */}
            <div className="card">
              <div className="card-header"><span className="card-title">Rating Distribution</span></div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={ratingDistData} layout="vertical" margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <XAxis type="number" tick={{ fill: '#8b90a8', fontSize: 11 }} />
                  <YAxis type="category" dataKey="star" tick={{ fill: '#ffb740', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#22263a', border: '1px solid #2e3248', color: '#e8eaf0', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#ffb740" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Sentiment Pie */}
            <div className="card">
              <div className="card-header"><span className="card-title">Sentiment Breakdown</span></div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" outerRadius={65} dataKey="value" label={({ name, value }) => value > 0 ? `${name}: ${value}` : ''}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                  </Pie>
                  <Legend />
                  <Tooltip contentStyle={{ background: '#22263a', border: '1px solid #2e3248', color: '#e8eaf0', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Reply Status Bar */}
            <div className="card">
              <div className="card-header"><span className="card-title">Reply Status</span></div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={barData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fill: '#8b90a8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#8b90a8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#22263a', border: '1px solid #2e3248', color: '#e8eaf0', fontSize: 12 }} />
                  <Bar dataKey="value" fill="#6c63ff" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ marginTop: 4, color: 'var(--color-text-muted)', fontSize: 12, textAlign: 'right' }}>
            Snapshot generated: {new Date(current.snapshotDate).toLocaleString()}
          </div>
        </>
      )}
    </div>
  );
};

export default AnalyticsPage;
