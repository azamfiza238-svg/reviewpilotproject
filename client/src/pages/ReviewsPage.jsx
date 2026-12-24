import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  Star,
  Search,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  Send,
  SkipForward,
  Calendar,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  MessageSquare,
  Building2,
  Clock,
  X,
  TrendingUp,
  RotateCcw,
  Bot,
  Check
} from 'lucide-react';
import api from '../api/axios';
import { subscribeToRealtime } from '../api/realtime';
import Spinner from '../components/Spinner';

const ReviewsPage = () => {
  const [reviews, setReviews] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    avgRating: 0,
    positiveCount: 0,
    neutralCount: 0,
    negativeCount: 0,
    pendingCount: 0,
    generatedCount: 0,
    editedCount: 0,
    approvedCount: 0,
    sentCount: 0,
    skippedCount: 0
  });

  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState(null);
  const [approvingId, setApprovingId] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const [skippingId, setSkippingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showReplyModal, setShowReplyModal] = useState(null); // Review object
  const [showAiLogModal, setShowAiLogModal] = useState(null); // Review object
  const [aiLogs, setAiLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Modal form states
  const [editedReply, setEditedReply] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [addForm, setAddForm] = useState({
    businessId: '',
    authorName: '',
    rating: 5,
    comment: '',
    source: 'manual',
    reviewDate: new Date().toISOString().split('T')[0]
  });
  const [savingAdd, setSavingAdd] = useState(false);
  const [addError, setAddError] = useState('');

  // Filters, Search & Sorting
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState(() => ({
    businessId: new URLSearchParams(window.location.search).get('businessId') || '',
    rating: '',
    sentiment: '',
    replyStatus: '',
    source: '',
    startDate: '',
    endDate: ''
  }));
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [sortBy, setSortBy] = useState('reviewDate');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Load reviews and stats from backend
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sortBy,
        order: sortOrder
      });

      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (filters.businessId) params.set('businessId', filters.businessId);
      if (filters.rating) params.set('rating', filters.rating);
      if (filters.sentiment) params.set('sentiment', filters.sentiment);
      if (filters.replyStatus) params.set('replyStatus', filters.replyStatus);
      if (filters.source) params.set('source', filters.source);
      if (filters.startDate) params.set('startDate', filters.startDate);
      if (filters.endDate) params.set('endDate', filters.endDate);

      const [revRes, bizRes] = await Promise.all([
        api.get(`/reviews?${params.toString()}`).catch((err) => {
          const msg = err.response?.data?.message || 'Failed to fetch reviews';
          toast.error(msg);
          return { data: { data: [], pagination: { total: 0, pages: 1 }, stats: null } };
        }),
        api.get('/businesses?limit=100').catch(() => ({ data: { data: [] } }))
      ]);

      setReviews(revRes.data.data || []);
      setPagination(revRes.data.pagination || { total: 0, pages: 1 });
      if (revRes.data.stats) {
        setStats(revRes.data.stats);
      }

      setBusinesses(bizRes.data.data || []);
    } catch {
      toast.error('Unexpected error loading reviews data');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortBy, sortOrder, debouncedSearch, filters]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => subscribeToRealtime((eventType) => {
    if (eventType === 'review.created' || eventType === 'reviews.synced') fetchData();
  }), [fetchData]);

  // Filter change handlers
  const handleFilterChange = (key, val) => {
    setFilters(prev => ({ ...prev, [key]: val }));
    setPage(1);
  };

  const handleFetchSelectedBusinessReviews = () => {
    setPage(1);
    setFilters(prev => ({ ...prev, businessId: selectedBusinessId }));
  };

  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedBusinessId('');
    setFilters({
      businessId: '',
      rating: '',
      sentiment: '',
      replyStatus: '',
      source: '',
      startDate: '',
      endDate: ''
    });
    setSortBy('reviewDate');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters = useMemo(() => {
    return Boolean(
      debouncedSearch ||
      filters.businessId ||
      filters.rating ||
      filters.sentiment ||
      filters.replyStatus ||
      filters.source ||
      filters.startDate ||
      filters.endDate ||
      sortBy !== 'reviewDate' ||
      sortOrder !== 'desc'
    );
  }, [debouncedSearch, filters, sortBy, sortOrder]);

  // ─── Actions ─────────────────────────────────────────────────────────────

  // Generate / Regenerate AI Reply
  const handleGenerateReply = async (reviewId) => {
    setGeneratingId(reviewId);
    try {
      const res = await api.post(`/reviews/${reviewId}/generate-reply`);
      toast.success(res.data.message || 'AI reply generated successfully!');
      const updatedReview = res.data.data;
      setReviews(prev => prev.map(r => r._id === reviewId ? updatedReview : r));
      if (showReplyModal && showReplyModal._id === reviewId) {
        setShowReplyModal(updatedReview);
        setEditedReply(updatedReview.aiReplyText || '');
      }
      fetchData();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to generate AI reply';
      toast.error(msg, { duration: 5000 });
    } finally {
      setGeneratingId(null);
    }
  };

  // Bulk generate for pending reviews
  const handleBulkGenerate = async () => {
    setBulkGenerating(true);
    try {
      const res = await api.post('/reviews/bulk-generate', {
        businessId: filters.businessId || undefined
      });
      toast.success(res.data.message || 'Bulk AI generation complete');
      fetchData();
    } catch (err) {
      const msg = err.response?.data?.message || 'Bulk generation failed';
      toast.error(msg, { duration: 5000 });
    } finally {
      setBulkGenerating(false);
    }
  };

  // Approve reply
  const handleApproveReply = async (reviewId) => {
    setApprovingId(reviewId);
    try {
      const res = await api.patch(`/reviews/${reviewId}/approve`);
      toast.success('Reply approved! Ready for publishing.');
      setReviews(prev => prev.map(r => r._id === reviewId ? res.data.data : r));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve reply');
    } finally {
      setApprovingId(null);
    }
  };

  // Skip reply
  const handleSkipReply = async (reviewId) => {
    if (!window.confirm('Skip reply for this review? It will be marked as resolved.')) return;
    setSkippingId(reviewId);
    try {
      const res = await api.patch(`/reviews/${reviewId}/skip`);
      toast.success('Review marked as skipped.');
      setReviews(prev => prev.map(r => r._id === reviewId ? res.data.data : r));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to skip review reply');
    } finally {
      setSkippingId(null);
    }
  };

  // Publish / Send reply
  const handleSendReply = async (reviewId) => {
    setSendingId(reviewId);
    try {
      const res = await api.patch(`/reviews/${reviewId}/send`);
      toast.success(res.data.message || 'Reply published to Google Business Profile.');
      setReviews(prev => prev.map(r => r._id === reviewId ? res.data.data : r));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish reply');
    } finally {
      setSendingId(null);
    }
  };

  // Delete review
  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Are you sure you want to delete this review? This action cannot be undone.')) return;
    setDeletingId(reviewId);
    try {
      await api.delete(`/reviews/${reviewId}`);
      toast.success('Review deleted successfully');
      setReviews(prev => prev.filter(r => r._id !== reviewId));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete review');
    } finally {
      setDeletingId(null);
    }
  };

  // Sync Google / External reviews
  const handleSyncReviews = async (businessId) => {
    const targetId = businessId || (businesses.length > 0 ? businesses[0]._id : null);
    if (!targetId) {
      return toast.error('Please create or select a business first');
    }
    setSyncing(true);
    try {
      const res = await api.post(`/businesses/${targetId}/sync-reviews`);
      toast.success(res.data.message || 'Reviews synced successfully');
      setShowSyncModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to sync reviews');
    } finally {
      setSyncing(false);
    }
  };

  // Modal open helpers
  const openEditModal = (review) => {
    setShowReplyModal(review);
    setEditedReply(review.editedReplyText || review.aiReplyText || '');
  };

  const handleSaveEdit = async () => {
    if (!editedReply.trim()) {
      return toast.error('Reply text cannot be empty');
    }
    setSavingEdit(true);
    try {
      const res = await api.patch(`/reviews/${showReplyModal._id}/edit-reply`, {
        editedReplyText: editedReply.trim()
      });
      toast.success('Reply updated successfully');
      setReviews(prev => prev.map(r => r._id === showReplyModal._id ? res.data.data : r));
      setShowReplyModal(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save reply');
    } finally {
      setSavingEdit(false);
    }
  };

  const openAiLogModal = async (review) => {
    setShowAiLogModal(review);
    setLoadingLogs(true);
    try {
      const res = await api.get(`/reviews/${review._id}/logs`);
      setAiLogs(res.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load AI logs');
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleAddReviewSubmit = async (e) => {
    e.preventDefault();
    setAddError('');
    if (!addForm.businessId) {
      setAddError('Please select a business');
      return;
    }
    setSavingAdd(true);
    try {
      await api.post('/reviews', {
        businessId: addForm.businessId,
        authorName: addForm.authorName.trim() || 'Anonymous',
        rating: Number(addForm.rating),
        comment: addForm.comment.trim(),
        source: addForm.source,
        reviewDate: addForm.reviewDate ? new Date(addForm.reviewDate) : new Date()
      });
      toast.success('Review created successfully!');
      setShowAddModal(false);
      setAddForm({
        businessId: '',
        authorName: '',
        rating: 5,
        comment: '',
        source: 'manual',
        reviewDate: new Date().toISOString().split('T')[0]
      });
      fetchData();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create review';
      setAddError(msg);
      toast.error(msg);
    } finally {
      setSavingAdd(false);
    }
  };

  const renderStars = (rating) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <Star
          key={i}
          size={14}
          fill={i <= rating ? '#fbbf24' : 'none'}
          color={i <= rating ? '#fbbf24' : '#4b5563'}
          style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 1 }}
        />
      );
    }
    return stars;
  };

  return (
    <div className="page">
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 24, fontWeight: 700, margin: 0 }}>
            Reviews Management
          </h1>
          <p style={{ margin: '4px 0 0 0', color: 'var(--color-text-muted)', fontSize: 13.5 }}>
            Monitor customer feedback, evaluate sentiment, and manage AI-crafted replies across all locations
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className="btn btn-secondary"
            onClick={() => setShowSyncModal(true)}
            disabled={syncing || businesses.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync Reviews'}
          </button>

          <button
            className="btn btn-secondary"
            onClick={handleBulkGenerate}
            disabled={bulkGenerating}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Sparkles size={14} className={bulkGenerating ? 'animate-spin' : ''} />
            {bulkGenerating ? 'Generating...' : 'Bulk AI Draft'}
          </button>

          <button
            className="btn btn-primary"
            onClick={() => {
              setAddError('');
              if (businesses.length > 0 && !addForm.businessId) {
                setAddForm(p => ({ ...p, businessId: businesses[0]._id }));
              }
              setShowAddModal(true);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={15} />
            Add Review
          </button>
        </div>
      </div>

      {/* ─── Live Aggregate Statistics Grid ─────────────────────────────────── */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {/* Total Reviews */}
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Total Reviews</span>
            <div className="stat-icon" style={{ background: 'rgba(124, 108, 246, 0.12)', color: 'var(--color-primary)' }}>
              <MessageSquare size={18} />
            </div>
          </div>
          <div className="stat-value">{stats.total || 0}</div>
          <div className="stat-footer" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Real-time aggregate across {businesses.length} {businesses.length === 1 ? 'business' : 'businesses'}
          </div>
        </div>

        {/* Average Rating */}
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Average Rating</span>
            <div className="stat-icon" style={{ background: 'rgba(251, 191, 36, 0.12)', color: '#fbbf24' }}>
              <Star size={18} fill="#fbbf24" />
            </div>
          </div>
          <div className="stat-value" style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span>{stats.avgRating ? stats.avgRating.toFixed(1) : '0.0'}</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-muted)' }}>/ 5.0</span>
          </div>
          <div className="stat-footer" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {renderStars(Math.round(stats.avgRating || 0))}
          </div>
        </div>

        {/* Sentiment Distribution */}
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Sentiment Breakdown</span>
            <div className="stat-icon" style={{ background: 'rgba(16, 224, 182, 0.12)', color: 'var(--color-positive)' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: 'var(--color-positive)', fontWeight: 600 }}>
                Pos: {stats.positiveCount || 0} ({stats.total ? Math.round(((stats.positiveCount || 0) / stats.total) * 100) : 0}%)
              </div>
              <div style={{ height: 4, background: 'rgba(16, 224, 182, 0.2)', borderRadius: 2, marginTop: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'var(--color-positive)', width: `${stats.total ? ((stats.positiveCount || 0) / stats.total) * 100 : 0}%` }} />
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: 'var(--color-neutral)', fontWeight: 600 }}>
                Neu: {stats.neutralCount || 0} ({stats.total ? Math.round(((stats.neutralCount || 0) / stats.total) * 100) : 0}%)
              </div>
              <div style={{ height: 4, background: 'rgba(255, 184, 77, 0.2)', borderRadius: 2, marginTop: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'var(--color-neutral)', width: `${stats.total ? ((stats.neutralCount || 0) / stats.total) * 100 : 0}%` }} />
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: 'var(--color-negative)', fontWeight: 600 }}>
                Neg: {stats.negativeCount || 0} ({stats.total ? Math.round(((stats.negativeCount || 0) / stats.total) * 100) : 0}%)
              </div>
              <div style={{ height: 4, background: 'rgba(255, 82, 113, 0.2)', borderRadius: 2, marginTop: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'var(--color-negative)', width: `${stats.total ? ((stats.negativeCount || 0) / stats.total) * 100 : 0}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Reply Pipeline */}
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Reply Status Pipeline</span>
            <div className="stat-icon" style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#818cf8' }}>
              <Bot size={18} />
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            <span className="badge badge-pending" title="Pending replies">
              Pending: {stats.pendingCount || 0}
            </span>
            <span className="badge badge-generated" title="AI Drafts generated">
              Drafts: {(stats.generatedCount || 0) + (stats.editedCount || 0)}
            </span>
            <span className="badge badge-approved" title="Approved for publishing">
              Approved: {stats.approvedCount || 0}
            </span>
            <span className="badge badge-sent" title="Published replies">
              Sent: {stats.sentCount || 0}
            </span>
            {stats.skippedCount > 0 && (
              <span className="badge badge-skipped" title="Skipped reviews">
                Skipped: {stats.skippedCount}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ─── Search & Filters Bar ───────────────────────────────────────────── */}
      <div className="card" style={{ padding: '16px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          {/* Keyword Search */}
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 200 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-muted)' }} />
            <input
              type="text"
              className="form-control"
              placeholder="Search author or comment..."
              style={{ paddingLeft: 34, height: 38 }}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Business Select */}
          <div style={{ flex: '1 1 150px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              aria-label="Business to fetch reviews"
              value={selectedBusinessId}
              onChange={e => setSelectedBusinessId(e.target.value)}
            >
              <option value="">All Businesses</option>
              {businesses.map(b => (
                <option key={b._id} value={b._id}>{b.businessName}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleFetchSelectedBusinessReviews}
            disabled={!selectedBusinessId || loading}
          >
            Fetch Reviews
          </button>

          {/* Rating Filter */}
          <div style={{ flex: '0 1 120px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              value={filters.rating}
              onChange={e => handleFilterChange('rating', e.target.value)}
            >
              <option value="">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>

          {/* Sentiment Filter */}
          <div style={{ flex: '0 1 130px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              value={filters.sentiment}
              onChange={e => handleFilterChange('sentiment', e.target.value)}
            >
              <option value="">All Sentiments</option>
              <option value="positive">Positive</option>
              <option value="neutral">Neutral</option>
              <option value="negative">Negative</option>
            </select>
          </div>

          {/* Reply Status Filter */}
          <div style={{ flex: '0 1 130px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              value={filters.replyStatus}
              onChange={e => handleFilterChange('replyStatus', e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="generated">Draft Generated</option>
              <option value="edited">Edited</option>
              <option value="approved">Approved</option>
              <option value="sent">Published (Sent)</option>
              <option value="skipped">Skipped</option>
            </select>
          </div>

          {/* Source Filter */}
          <div style={{ flex: '0 1 120px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              value={filters.source}
              onChange={e => handleFilterChange('source', e.target.value)}
            >
              <option value="">All Sources</option>
              <option value="google">Google</option>
              <option value="manual">Manual</option>
              <option value="sample">Sample (Stored)</option>
            </select>
          </div>

          {/* Sort By */}
          <div style={{ flex: '0 1 140px' }}>
            <select
              className="form-control"
              style={{ height: 38 }}
              value={`${sortBy}-${sortOrder}`}
              onChange={e => {
                const [sb, so] = e.target.value.split('-');
                setSortBy(sb);
                setSortOrder(so);
                setPage(1);
              }}
            >
              <option value="reviewDate-desc">Newest First</option>
              <option value="reviewDate-asc">Oldest First</option>
              <option value="rating-desc">Highest Rating</option>
              <option value="rating-asc">Lowest Rating</option>
              <option value="authorName-asc">Author (A-Z)</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleClearFilters}
              style={{ height: 38, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RotateCcw size={13} />
              Reset
            </button>
          )}
        </div>

        {/* Date Range Row */}
        <div style={{ display: 'flex', gap: 12, marginTop: 12, alignItems: 'center', fontSize: 13 }}>
          <span style={{ color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={14} /> Date Range:
          </span>
          <input
            type="date"
            className="form-control"
            style={{ width: 140, height: 32, fontSize: 12 }}
            value={filters.startDate}
            onChange={e => handleFilterChange('startDate', e.target.value)}
            title="Start Date"
          />
          <span style={{ color: 'var(--color-text-muted)' }}>to</span>
          <input
            type="date"
            className="form-control"
            style={{ width: 140, height: 32, fontSize: 12 }}
            value={filters.endDate}
            onChange={e => handleFilterChange('endDate', e.target.value)}
            title="End Date"
          />
          {(filters.startDate || filters.endDate) && (
            <button
              className="btn btn-secondary btn-sm"
              style={{ padding: '2px 8px', fontSize: 11 }}
              onClick={() => {
                handleFilterChange('startDate', '');
                handleFilterChange('endDate', '');
              }}
            >
              Clear Dates
            </button>
          )}
        </div>
      </div>

      {/* ─── Reviews Table & List ───────────────────────────────────────────── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px 0', textAlign: 'center' }}>
            <Spinner />
            <div style={{ marginTop: 14, color: 'var(--color-text-muted)', fontSize: 13 }}>Loading reviews...</div>
          </div>
        ) : reviews.length === 0 ? (
          <div className="empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(124, 108, 246, 0.1)', color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <MessageSquare size={28} />
            </div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 600 }}>No reviews found</h3>
            <p style={{ margin: '0 0 20px 0', color: 'var(--color-text-muted)', fontSize: 13.5, maxWidth: 440, marginLeft: 'auto', marginRight: 'auto' }}>
              {hasActiveFilters
                ? 'No reviews match your current filter parameters. Try clearing or relaxing filters.'
                : 'Get started by syncing reviews from Google or manually adding customer feedback.'}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              {hasActiveFilters ? (
                <button className="btn btn-secondary" onClick={handleClearFilters}>
                  Clear Filters
                </button>
              ) : (
                <>
                  <button className="btn btn-secondary" onClick={() => setShowSyncModal(true)} disabled={businesses.length === 0}>
                    <RefreshCw size={14} style={{ marginRight: 6 }} /> Sync Reviews
                  </button>
                  <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
                    <Plus size={14} style={{ marginRight: 6 }} /> Add Review
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="table-wrapper" style={{ margin: 0 }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 220 }}>Author & Business</th>
                  <th style={{ width: 140 }}>Rating & Sentiment</th>
                  <th>Customer Feedback</th>
                  <th style={{ width: 140 }}>Reply Status</th>
                  <th style={{ width: 260 }}>Reply Draft / Response</th>
                  <th style={{ width: 150, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map(review => {
                  const replyText = review.editedReplyText || review.aiReplyText;
                  const isPending = review.replyStatus === 'pending';
                  const isDraft = ['generated', 'edited'].includes(review.replyStatus);
                  const isApproved = review.replyStatus === 'approved';
                  const isSent = review.replyStatus === 'sent';
                  const isSkipped = review.replyStatus === 'skipped';

                  return (
                    <tr key={review._id}>
                      {/* Author & Business Column */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                            {review.authorName}
                          </span>
                          <span className={`badge-source badge-source-${review.source || 'manual'}`} title={`Source: ${review.source}`}>
                            {review.source || 'manual'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          <Building2 size={12} style={{ color: 'var(--color-primary)' }} />
                          <span style={{ fontSize: 11.5, color: 'var(--color-primary)', fontWeight: 500 }}>
                            {review.businessId?.businessName || 'Business'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
                          {new Date(review.reviewDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                        </div>
                      </td>

                      {/* Rating & Sentiment Column */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
                          {renderStars(review.rating)}
                        </div>
                        <span className={`badge badge-${review.sentiment}`}>
                          {review.sentiment}
                        </span>
                      </td>

                      {/* Comment Column */}
                      <td>
                        <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-text)', maxHeight: 80, overflowY: 'auto' }}>
                          {review.comment ? (
                            review.comment
                          ) : (
                            <em style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>No text comment provided.</em>
                          )}
                        </div>
                      </td>

                      {/* Reply Status Column */}
                      <td>
                        <span className={`badge badge-${review.replyStatus}`}>
                          {review.replyStatus === 'sent' ? 'published' : review.replyStatus}
                        </span>
                        {review.repliedAt && (
                          <div style={{ fontSize: 10.5, color: 'var(--color-text-muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={10} />
                            {new Date(review.repliedAt).toLocaleDateString()}
                          </div>
                        )}
                      </td>

                      {/* Reply Draft / Response Column */}
                      <td>
                        {replyText ? (
                          <div style={{ background: 'var(--color-surface2)', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border-subtle)' }}>
                            <div style={{ fontSize: 12, color: 'var(--color-text)', maxHeight: 60, overflowY: 'auto', lineHeight: 1.4 }}>
                              {replyText}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 4 }}>
                              <button
                                onClick={() => openAiLogModal(review)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--color-primary)',
                                  fontSize: 11,
                                  padding: 0,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4
                                }}
                              >
                                <Bot size={11} /> AI Log
                              </button>
                              {review.editedReplyText && (
                                <span style={{ fontSize: 10, color: '#38bdf8' }}>Edited</span>
                              )}
                            </div>
                          </div>
                        ) : isSkipped ? (
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 12, fontStyle: 'italic' }}>
                            [Reply skipped]
                          </span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 12, fontStyle: 'italic' }}>
                            — Awaiting AI draft —
                          </span>
                        )}
                      </td>

                      {/* Actions Column */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                          {/* Pending: Generate or Skip */}
                          {isPending && (
                            <>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => handleGenerateReply(review._id)}
                                disabled={generatingId === review._id}
                                title="Generate AI Draft Reply"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', fontSize: 11.5 }}
                              >
                                <Sparkles size={12} className={generatingId === review._id ? 'animate-spin' : ''} />
                                {generatingId === review._id ? 'Drafting...' : 'Generate'}
                              </button>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleSkipReply(review._id)}
                                disabled={skippingId === review._id}
                                title="Skip reply"
                                style={{ padding: '4px 8px', fontSize: 11.5 }}
                              >
                                <SkipForward size={12} />
                              </button>
                            </>
                          )}

                          {/* Draft (Generated / Edited): Edit, Approve, Skip */}
                          {isDraft && (
                            <>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEditModal(review)}
                                title="Edit reply text"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', fontSize: 11.5 }}
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              <button
                                className="btn btn-success btn-sm"
                                onClick={() => handleApproveReply(review._id)}
                                disabled={approvingId === review._id}
                                title="Approve reply for publication"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', fontSize: 11.5 }}
                              >
                                <CheckCircle2 size={12} />
                                {approvingId === review._id ? '...' : 'Approve'}
                              </button>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleSkipReply(review._id)}
                                disabled={skippingId === review._id}
                                title="Skip reply"
                                style={{ padding: '4px 6px', fontSize: 11.5 }}
                              >
                                <SkipForward size={12} />
                              </button>
                            </>
                          )}

                          {/* Approved: Publish or Edit */}
                          {isApproved && (
                            <>
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ background: 'linear-gradient(135deg, #7c6cf6, #9b51e0)', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', fontSize: 11.5 }}
                                onClick={() => handleSendReply(review._id)}
                                disabled={sendingId === review._id}
                                title="Publish reply"
                              >
                                <Send size={12} className={sendingId === review._id ? 'animate-spin' : ''} />
                                {sendingId === review._id ? 'Publishing...' : 'Publish'}
                              </button>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEditModal(review)}
                                title="Edit reply"
                                style={{ padding: '4px 8px' }}
                              >
                                <Edit3 size={12} />
                              </button>
                            </>
                          )}

                          {/* Sent / Published */}
                          {isSent && (
                            <span style={{ fontSize: 11.5, color: 'var(--color-positive)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Check size={13} /> Published
                            </span>
                          )}

                          {/* Skipped: Allow re-drafting */}
                          {isSkipped && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleGenerateReply(review._id)}
                              disabled={generatingId === review._id}
                              title="Re-open and generate reply"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', fontSize: 11 }}
                            >
                              <RefreshCw size={11} /> Re-open
                            </button>
                          )}

                          {/* Delete Review */}
                          <button
                            onClick={() => handleDeleteReview(review._id)}
                            disabled={deletingId === review._id}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--color-danger)',
                              padding: '4px',
                              cursor: 'pointer',
                              opacity: 0.65,
                              transition: 'opacity 0.2s',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                            onMouseEnter={e => e.currentTarget.style.opacity = 1}
                            onMouseLeave={e => e.currentTarget.style.opacity = 0.65}
                            title="Delete review record"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            {pagination.pages > 1 && (
              <div className="pagination" style={{ padding: '14px 20px' }}>
                <span className="pagination-info">
                  Showing {(page - 1) * limit + 1} - {Math.min(page * limit, pagination.total)} of {pagination.total} reviews
                </span>
                <div style={{ display: 'inline-flex', gap: 8 }}>
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', padding: '0 8px' }}>
                    Page {page} of {pagination.pages}
                  </span>
                  <button
                    disabled={page === pagination.pages}
                    onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Add Review Modal ──────────────────────────────────────────────── */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Plus size={18} style={{ color: 'var(--color-primary)' }} />
                Add Review
              </h3>
              <button className="modal-close" onClick={() => setShowAddModal(false)}>
                <X size={16} />
              </button>
            </div>

            {addError && (
              <div className="alert-error" style={{ marginBottom: 16 }}>
                <AlertCircle size={15} />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddReviewSubmit}>
              <div className="form-group">
                <label>Business *</label>
                <select
                  className="form-control"
                  value={addForm.businessId}
                  onChange={e => setAddForm(p => ({ ...p, businessId: e.target.value }))}
                  required
                >
                  <option value="">Select a business</option>
                  {businesses.map(b => (
                    <option key={b._id} value={b._id}>{b.businessName}</option>
                  ))}
                </select>
              </div>

              <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label>Customer Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Rachel Adams"
                    value={addForm.authorName}
                    onChange={e => setAddForm(p => ({ ...p, authorName: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label>Rating *</label>
                  <select
                    className="form-control"
                    value={addForm.rating}
                    onChange={e => setAddForm(p => ({ ...p, rating: Number(e.target.value) }))}
                  >
                    <option value="5">5 ★★★★★ Excellent</option>
                    <option value="4">4 ★★★★☆ Good</option>
                    <option value="3">3 ★★★☆☆ Average</option>
                    <option value="2">2 ★★☆☆☆ Poor</option>
                    <option value="1">1 ★☆☆☆☆ Terrible</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Review Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={addForm.reviewDate}
                  onChange={e => setAddForm(p => ({ ...p, reviewDate: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label>Review Text</label>
                <textarea
                  className="form-control"
                  rows={4}
                  placeholder="Enter customer's review comment..."
                  value={addForm.comment}
                  onChange={e => setAddForm(p => ({ ...p, comment: e.target.value }))}
                />
              </div>

              <div className="modal-footer" style={{ marginTop: 20 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingAdd}>
                  {savingAdd ? 'Saving...' : 'Create Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Sync Reviews Modal ────────────────────────────────────────────── */}
      {showSyncModal && (
        <div className="modal-overlay" onClick={() => setShowSyncModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <RefreshCw size={18} style={{ color: 'var(--color-primary)' }} />
                Sync Reviews
              </h3>
              <button className="modal-close" onClick={() => setShowSyncModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 13.5, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>
                Select a business to load its stored reviews from MongoDB. Sample and manually entered reviews are stored in the database and not published to Google.
              </p>
            </div>

            <div className="form-group">
              <label>Target Business</label>
              <select
                className="form-control"
                id="sync-biz-select"
                defaultValue={businesses.length > 0 ? businesses[0]._id : ''}
              >
                {businesses.map(b => (
                  <option key={b._id} value={b._id}>{b.businessName}</option>
                ))}
              </select>
            </div>

            <div className="modal-footer" style={{ marginTop: 20 }}>
              <button className="btn btn-secondary" onClick={() => setShowSyncModal(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={syncing || businesses.length === 0}
                onClick={() => {
                  const select = document.getElementById('sync-biz-select');
                  handleSyncReviews(select?.value);
                }}
              >
                {syncing ? 'Syncing...' : 'Start Sync'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Edit Reply Modal ──────────────────────────────────────────────── */}
      {showReplyModal && (
        <div className="modal-overlay" onClick={() => setShowReplyModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Edit3 size={18} style={{ color: 'var(--color-primary)' }} />
                Edit Reply Draft
              </h3>
              <button className="modal-close" onClick={() => setShowReplyModal(null)}>
                <X size={16} />
              </button>
            </div>

            {/* Original Customer Context */}
            <div style={{ marginBottom: 16, background: 'var(--color-surface2)', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{showReplyModal.authorName}</span>
                <span style={{ fontSize: 12 }}>{renderStars(showReplyModal.rating)}</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                {showReplyModal.comment || 'No text comment provided.'}
              </div>
            </div>

            {/* Editable Response */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ margin: 0 }}>Business Response</label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={() => handleGenerateReply(showReplyModal._id)}
                  disabled={generatingId === showReplyModal._id}
                >
                  <Sparkles size={11} className={generatingId === showReplyModal._id ? 'animate-spin' : ''} />
                  Regenerate with AI
                </button>
              </div>
              <textarea
                className="form-control"
                rows={6}
                value={editedReply}
                onChange={e => setEditedReply(e.target.value)}
                placeholder="Write your professional customer reply here..."
              />
            </div>

            <div className="modal-footer" style={{ marginTop: 20 }}>
              <button className="btn btn-secondary" onClick={() => setShowReplyModal(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveEdit} disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── AI Log Details Modal ─────────────────────────────────────────── */}
      {showAiLogModal && (
        <div className="modal-overlay" onClick={() => setShowAiLogModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={18} style={{ color: 'var(--color-primary)' }} />
                AI Generation History
              </h3>
              <button className="modal-close" onClick={() => setShowAiLogModal(null)}>
                <X size={16} />
              </button>
            </div>

            {loadingLogs ? (
              <div style={{ padding: '30px 0', textAlign: 'center' }}>
                <Spinner />
              </div>
            ) : aiLogs.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 0', textAlign: 'center' }}>
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
                  No generation audit logs found for this review.
                </p>
              </div>
            ) : (
              <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                {aiLogs.map((log, idx) => (
                  <div
                    key={log._id || idx}
                    style={{
                      background: 'var(--color-surface2)',
                      padding: 14,
                      borderRadius: 8,
                      marginBottom: 12,
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`badge ${log.status === 'error' ? 'badge-negative' : 'badge-approved'}`} style={{ fontFamily: 'monospace', fontSize: 11 }}>
                          {log.model || 'gemini-3.5-flash-lite'}
                        </span>
                        <span className={`badge ${log.status === 'error' ? 'badge-negative' : 'badge-positive'}`} style={{ fontSize: 10.5 }}>
                          {log.status === 'error' ? 'Failed' : 'Success'}
                        </span>
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                        {new Date(log.generatedAt).toLocaleString()}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12, marginBottom: 10 }}>
                      <div>Duration: <strong>{log.durationMs}ms</strong></div>
                      <div>Tokens Used: <strong>{log.tokensUsed || '—'}</strong></div>
                    </div>

                    {log.errorMessage && (
                      <div style={{ marginBottom: 10, background: 'rgba(255, 82, 113, 0.1)', border: '1px solid rgba(255, 82, 113, 0.25)', padding: 10, borderRadius: 6, fontSize: 12, color: 'var(--color-negative)' }}>
                        <strong>Error:</strong> {log.errorMessage}
                      </div>
                    )}

                    {log.promptUsed && (
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 2 }}>Prompt Context:</div>
                        <div style={{ fontSize: 11, fontFamily: 'monospace', background: 'var(--color-bg)', padding: 8, borderRadius: 6, maxHeight: 90, overflowY: 'auto', whiteSpace: 'pre-wrap', color: 'var(--color-text-muted)' }}>
                          {log.promptUsed}
                        </div>
                      </div>
                    )}

                    {log.aiResponse && (
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 2 }}>AI Generated Response:</div>
                        <div style={{ fontSize: 12.5, background: 'var(--color-bg)', padding: 10, borderRadius: 6, lineHeight: 1.4 }}>
                          {log.aiResponse}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="modal-footer" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setShowAiLogModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewsPage;
