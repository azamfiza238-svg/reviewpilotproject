import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Building2,
  Plus,
  Edit2,
  Trash2,
  Sliders,
  RefreshCw,
  Globe,
  Phone,
  MapPin,
  X,
  ChevronLeft,
  ChevronRight,
  Info,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import api from '../api/axios';
import { subscribeToRealtime } from '../api/realtime';
import Spinner from '../components/Spinner';

const EMPTY_FORM = {
  businessName: '',
  category: '',
  address: '',
  phone: '',
  website: ''
};

const BusinessesPage = () => {
  const navigate = useNavigate();
  const autoOpenImport = new URLSearchParams(window.location.search).get('addLocation') === '1';
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [profileInput, setProfileInput] = useState('');
  const [fetchingReviews, setFetchingReviews] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});

  // Create / Edit modal state
  const [showModal, setShowModal] = useState(autoOpenImport);
  const [modalMode, setModalMode] = useState('google');
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [loadingImportLocations, setLoadingImportLocations] = useState(autoOpenImport);
  const [importingLocation, setImportingLocation] = useState(false);
  const [googleAccountConnected, setGoogleAccountConnected] = useState(false);
  const [googleSetupIncomplete, setGoogleSetupIncomplete] = useState(false);

  // Details modal state
  const [detailsBiz, setDetailsBiz] = useState(null);

  // AI Response Settings modal state
  const [settingsBiz, setSettingsBiz] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    tone: 'professional',
    aiModel: 'gemini-3.5-flash-lite',
    autoReplyEnabled: false,
    language: 'en',
    maxReplyLength: 300,
    customInstructions: ''
  });
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Google Connection modal state
  const [googleBiz, setGoogleBiz] = useState(null);
  const [googleStatus, setGoogleStatus] = useState(null);
  const [googleLocations, setGoogleLocations] = useState([]);
  const [selectedGoogleLocation, setSelectedGoogleLocation] = useState('');
  const [loadingGoogle, setLoadingGoogle] = useState(false);

  // Sync reviews state
  const [syncingId, setSyncingId] = useState(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/businesses?page=${page}&limit=10`);
      setBusinesses(res.data.data || []);
      setPagination(res.data.pagination || {});
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load businesses');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses]);

  useEffect(() => subscribeToRealtime((eventType) => {
    if (eventType === 'review.created' || eventType === 'reviews.synced') fetchBusinesses();
  }), [fetchBusinesses]);

  const loadImportLocations = useCallback(async () => {
    try {
      const setupRes = await api.get('/businesses/google/setup-status');
      if (!setupRes.data.data.ready) {
        setGoogleSetupIncomplete(true);
        setGoogleAccountConnected(false);
        return;
      }
      setGoogleSetupIncomplete(false);
      const res = await api.get('/businesses/google/locations');
      setGoogleLocations(res.data.data || []);
      setGoogleAccountConnected(true);
    } catch (err) {
      if (err.response?.status !== 409) {
        setFormError(err.response?.data?.message || 'Could not load Google Business Profile locations');
      }
    } finally {
      setLoadingImportLocations(false);
    }
  }, []);

  const openCreate = useCallback(async () => {
    setEditTarget(null);
    setModalMode('google');
    setForm(EMPTY_FORM);
    setFormError('');
    setShowModal(true);
    setGoogleLocations([]);
    setSelectedGoogleLocation('');
    setGoogleAccountConnected(false);
    setGoogleSetupIncomplete(false);
    setLoadingImportLocations(true);
    await loadImportLocations();
  }, [loadImportLocations]);

  const openManualCreate = () => {
    setEditTarget(null);
    setModalMode('manual');
    setForm(EMPTY_FORM);
    setFormError('');
    setShowModal(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('googleConnection');
    const shouldOpenImport = params.get('addLocation') === '1';
    let cancelled = false;
    if (result === 'connected') toast.success('Google account connected. Select one of its managed locations.');
    else if (result === 'denied') toast.error('Google authorization was cancelled. Grant Business Profile access to connect.');
    else if (result === 'no-accounts') toast.error('This Google account has no accessible Business Profile accounts.');
    else if (result === 'missing-refresh-token') toast.error('Google did not return a refresh token. Re-authorize and grant offline access.');
    else if (result === 'api-access-denied') toast.error('Google Business Profile API access was denied (403). Verify API approval in Google Cloud Console.');
    else if (result) toast.error('Google connection did not complete. Check your Google API and OAuth configuration.');
    if (shouldOpenImport) {
      api.get('/businesses/google/setup-status')
        .then(setupRes => {
          if (cancelled) return;
          if (!setupRes.data.data.ready) {
            setGoogleSetupIncomplete(true);
            return;
          }
          setGoogleSetupIncomplete(false);
          return api.get('/businesses/google/locations')
            .then(res => {
              if (!cancelled) {
                setGoogleLocations(res.data.data || []);
                setGoogleAccountConnected(true);
              }
            })
            .catch(err => {
              if (!cancelled && err.response?.status !== 409) {
                setFormError(err.response?.data?.message || 'Could not load Google Business Profile locations');
              }
            });
        })
        .catch(err => {
          if (!cancelled) {
            setFormError(err.response?.data?.message || 'Could not load Google Business Profile locations');
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingImportLocations(false);
        });
    }
    if (!result && !shouldOpenImport) return;
    params.delete('googleConnection');
    params.delete('addLocation');
    const query = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    return () => {
      cancelled = true;
    };
  }, []);

  const openEdit = (biz) => {
    setEditTarget(biz);
    setForm({
      businessName: biz.businessName || '',
      category: biz.category || '',
      address: biz.address || '',
      phone: biz.phone || '',
      website: biz.website || ''
    });
    setFormError('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setModalMode('google');
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setGoogleLocations([]);
    setSelectedGoogleLocation('');
  };

  const openDetails = async (biz) => {
    try {
      const res = await api.get(`/businesses/${biz._id}`);
      setDetailsBiz(res.data.data);
    } catch {
      toast.error('Failed to load business details');
      setDetailsBiz(biz);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.businessName.trim()) {
      return setFormError('Business name is required');
    }

    setSaving(true);
    setFormError('');

    try {
      if (editTarget) {
        await api.put(`/businesses/${editTarget._id}`, form);
        toast.success(`"${form.businessName}" updated successfully!`);
      } else {
        await api.post('/businesses', form);
        toast.success(`"${form.businessName}" added successfully!`);
      }
      closeModal();
      fetchBusinesses();
    } catch (err) {
      const msg = err.response?.data?.message
        || (err.response?.data?.errors && err.response.data.errors[0]?.msg)
        || 'Failed to save business';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogleForImport = async () => {
    setLoadingImportLocations(true);
    try {
      const res = await api.post('/businesses/google/connect');
      window.location.assign(res.data.data.authorizationUrl);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not start Google authorization');
      setLoadingImportLocations(false);
    }
  };

  const handleImportGoogleLocation = async () => {
    if (!selectedGoogleLocation) return;
    setImportingLocation(true);
    setFormError('');
    try {
      const res = await api.post('/businesses/google/import', {
        locationName: selectedGoogleLocation
      });
      toast.success(`${res.data.data.businessName} added from your Google Business Profile.`);
      closeModal();
      fetchBusinesses();
    } catch (err) {
      const message = err.response?.data?.message || 'Could not add this Google location';
      setFormError(message);
      toast.error(message);
    } finally {
      setImportingLocation(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/businesses/${deleteTarget._id}`);
      toast.success(`"${deleteTarget.businessName}" deleted successfully`);
      setDeleteTarget(null);
      fetchBusinesses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete business');
    } finally {
      setDeleting(false);
    }
  };

  // ─── AI Response Settings ──────────────────────────────────────────────────
  const openSettings = async (biz) => {
    setSettingsBiz(biz);
    setLoadingSettings(true);
    try {
      const res = await api.get(`/businesses/${biz._id}/settings`);
      if (res.data.data) {
        setSettingsForm({
          tone: res.data.data.tone || 'professional',
          aiModel: res.data.data.aiModel || 'gemini-3.5-flash-lite',
          autoReplyEnabled: !!res.data.data.autoReplyEnabled,
          language: res.data.data.language || 'en',
          maxReplyLength: res.data.data.maxReplyLength || 300,
          customInstructions: res.data.data.customInstructions || ''
        });
      }
    } catch {
      toast.error('Failed to load settings');
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.put(`/businesses/${settingsBiz._id}/settings`, settingsForm);
      toast.success('AI response preferences saved!');
      setSettingsBiz(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  // ─── Google Connection & Sync ──────────────────────────────────────────────
  const openGoogle = async (biz) => {
    setGoogleBiz(biz);
    setGoogleLocations([]);
    setSelectedGoogleLocation(biz.googleLocationName || '');
    setLoadingGoogle(true);
    try {
      const res = await api.get(`/businesses/${biz._id}/google-status`);
      setGoogleStatus(res.data.data);
      if (res.data.data.connected) {
        const locationsRes = await api.get(`/businesses/${biz._id}/google-locations`);
        setGoogleLocations(locationsRes.data.data || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Google connection status');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleConnectGoogle = async () => {
    setLoadingGoogle(true);
    try {
      const res = await api.post(`/businesses/${googleBiz._id}/google-connect`);
      window.location.assign(res.data.data.authorizationUrl);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start Google authorization');
      setLoadingGoogle(false);
    }
  };

  const handleSelectGoogleLocation = async () => {
    setLoadingGoogle(true);
    try {
      await api.post(`/businesses/${googleBiz._id}/google-location`, {
        locationName: selectedGoogleLocation
      });
      toast.success('Google Business Profile location linked.');
      const statusRes = await api.get(`/businesses/${googleBiz._id}/google-status`);
      setGoogleStatus(statusRes.data.data);
      fetchBusinesses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to link Google location');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!window.confirm('Disconnect this Google account for all linked business locations?')) return;
    setLoadingGoogle(true);
    try {
      await api.post(`/businesses/${googleBiz._id}/google-disconnect`);
      toast.success('Google Business Profile disconnected');
      const res = await api.get(`/businesses/${googleBiz._id}/google-status`);
      setGoogleStatus(res.data.data);
      setGoogleLocations([]);
      fetchBusinesses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to disconnect');
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleSyncReviews = async (bizId, name) => {
    setSyncingId(bizId);
    try {
      const res = await api.post(`/businesses/${bizId}/sync-reviews`);
      toast.success(res.data.message || `Synced reviews for ${name}!`);
      fetchBusinesses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to sync reviews');
    } finally {
      setSyncingId(null);
    }
  };

  const handleFetchReviewsByInput = async (e) => {
    e.preventDefault();
    const trimmed = profileInput.trim();
    if (!trimmed || trimmed.length < 2) {
      setProfileError('Please enter a business name or Google Business Profile URL.');
      return;
    }

    setFetchingReviews(true);
    setProfileError('');
    try {
      const res = await api.post('/businesses/fetch-reviews', { businessInput: trimmed });
      const { business } = res.data.data;
      toast.success(res.data.message || `Loaded reviews for "${business.businessName}".`);
      setProfileInput('');
      await fetchBusinesses();
      navigate(`/reviews?businessId=${business._id}`);
    } catch (err) {
      const status = err.response?.status;
      const friendlyMsg = status && status < 500 && err.response?.data?.message
        ? err.response.data.message
        : 'Could not load reviews right now. Please check your input and try again.';
      setProfileError(friendlyMsg);
      toast.error(friendlyMsg);
    } finally {
      setFetchingReviews(false);
    }
  };

  return (
    <div className="businesses-page">
      <div className="page-header">
        <div>
          <h2>Business Profiles</h2>
          <p>Add business details, link verified Google locations, and configure AI reply preferences</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={openManualCreate}>
            <Plus size={16} /> Add Business Profile
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Google Location
          </button>
        </div>
      </div>

      {/* Connect Business Profile & Fetch Reviews Card */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div>
            <span className="card-title">Connect Business Profile &amp; Fetch Reviews</span>
            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', marginTop: 4 }}>
              Enter any business name or Google Business Profile URL to load its stored reviews from MongoDB.
            </p>
          </div>
        </div>
        {profileError && (
          <div className="alert alert-error" style={{ marginBottom: 12 }}>
            <AlertTriangle size={16} />
            <div>{profileError}</div>
          </div>
        )}
        <form onSubmit={handleFetchReviewsByInput} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            className="form-control"
            style={{ flex: 1, minWidth: 260 }}
            placeholder="Enter business name or Google Business Profile URL (e.g. Skyline Cafe or https://maps.google.com/...)"
            value={profileInput}
            onChange={(e) => {
              setProfileInput(e.target.value);
              if (profileError) setProfileError('');
            }}
            disabled={fetchingReviews}
          />
          <button type="submit" className="btn btn-primary" disabled={fetchingReviews}>
            <RefreshCw size={15} className={fetchingReviews ? 'spin-icon' : ''} />
            {fetchingReviews ? 'Fetching...' : 'Fetch Reviews'}
          </button>
        </form>
      </div>

      <div className="card">
        {loading ? (
          <Spinner />
        ) : businesses.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Building2 size={36} />
            </div>
            <h3>No businesses added yet</h3>
            <p>Add business details or connect a managed Google location to start organizing reviews and AI responses.</p>
            <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={openCreate}>
              <Plus size={16} /> Add Your First Google Location
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Business Name & Location</th>
                  <th>Category</th>
                  <th>Reviews & Rating</th>
                  <th>Status</th>
                  <th>AI Tone</th>
                  <th>Google Profile</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {businesses.map((biz) => {
                  const stats = biz.reviewStats || { totalReviews: 0, avgRating: 0, pendingCount: 0 };
                  return (
                    <tr key={biz._id}>
                      <td>
                        <div
                          style={{ fontWeight: 600, color: 'var(--color-text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
                          onClick={() => openDetails(biz)}
                          title="Click to view details"
                        >
                          {biz.businessName}
                          <Info size={13} color="var(--color-primary)" />
                        </div>
                        {biz.address ? (
                          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <MapPin size={11} />
                            <span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {biz.address}
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                          {biz.category || '—'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: 'var(--color-warning)', fontWeight: 600 }}>
                            ★ {stats.avgRating || '—'}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            ({stats.totalReviews} reviews)
                          </span>
                        </div>
                        {stats.pendingCount > 0 ? (
                          <span className="badge badge-pending" style={{ marginTop: 4, display: 'inline-block', fontSize: 10 }}>
                            {stats.pendingCount} pending
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <span className={`badge badge-${biz.status}`}>{biz.status}</span>
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ borderColor: 'rgba(124, 108, 246, 0.4)', color: 'var(--color-primary)' }}
                          onClick={() => openSettings(biz)}
                          title="Configure AI voice tone and reply guidelines"
                        >
                          <Sliders size={13} /> Tone
                        </button>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSyncReviews(biz._id, biz.businessName)}
                            disabled={syncingId === biz._id}
                            title="Sync reviews from Google"
                          >
                            <RefreshCw size={12} className={syncingId === biz._id ? 'spin-icon' : ''} />
                            {syncingId === biz._id ? 'Syncing...' : 'Sync'}
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => openGoogle(biz)}
                            title="Google Profile Details"
                          >
                            <Globe size={12} /> Link
                          </button>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEdit(biz)}
                            title="Edit business information"
                          >
                            <Edit2 size={12} /> Edit
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => setDeleteTarget(biz)}
                            title="Delete this business"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {pagination.pages > 1 && (
              <div className="pagination">
                <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft size={14} /> Prev
                </button>
                <span className="pagination-info">
                  Page {page} of {pagination.pages} ({pagination.total} total)
                </span>
                <button disabled={page === pagination.pages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Create / Edit Business Modal ────────────────────────────────────── */}
      {showModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editTarget ? 'Edit Business Profile' : modalMode === 'manual' ? 'Add Business Profile' : 'Add Google Business Location'}
              </h3>
              <button className="modal-close" onClick={closeModal}>
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="alert alert-error" style={{ marginBottom: 16 }}>
                <AlertTriangle size={16} />
                <div>{formError}</div>
              </div>
            )}

            {editTarget || modalMode === 'manual' ? (
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Business Name *</label>
                <input
                  name="businessName"
                  className="form-control"
                  placeholder="e.g. Skyline Bistro & Café"
                  value={form.businessName}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Category</label>
                  <input
                    name="category"
                    className="form-control"
                    placeholder="e.g. Restaurant, Bakery, Dental Clinic"
                    value={form.category}
                    onChange={handleChange}
                  />
                </div>
                <div className="form-group">
                  <label>Phone Number</label>
                  <input
                    name="phone"
                    className="form-control"
                    placeholder="e.g. +1 (555) 234-5678"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Street Address</label>
                <input
                  name="address"
                  className="form-control"
                  placeholder="123 Main Street, Suite 400, City, State"
                  value={form.address}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>Website URL (optional)</label>
                <input
                  name="website"
                  type="url"
                  className="form-control"
                  placeholder="https://example.com"
                  value={form.website}
                  onChange={handleChange}
                />
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editTarget ? 'Save Changes' : 'Save Business Profile'}
                </button>
              </div>
            </form>
            ) : (
              <div>
                <p style={{ marginBottom: 18, color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                  Add businesses only from locations managed by your Google Business Profile. The business name and address will come from Google; no coordinates or manual business details are needed.
                </p>
                {loadingImportLocations ? (
                  <Spinner />
                ) : googleSetupIncomplete ? (
                  <div>
                    <div className="alert alert-error" style={{ marginBottom: 16 }}>
                      <AlertTriangle size={16} />
                      <div>
                        Google Business Profile connection isn’t available yet. Please contact your ReviewPilot administrator to finish setup.
                      </div>
                    </div>
                    <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                      Once setup is complete, reopen this window to connect your Google account.
                    </p>
                    <div className="modal-footer">
                      <button className="btn btn-secondary" onClick={closeModal}>Close</button>
                    </div>
                  </div>
                ) : !googleAccountConnected ? (
                  <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={closeModal}>Cancel</button>
                    <button className="btn btn-primary" onClick={handleConnectGoogleForImport}>
                      <Globe size={14} /> Connect Google account
                    </button>
                  </div>
                ) : (
                  <>
                    {googleLocations.length > 0 ? (
                      <div className="form-group">
                        <label htmlFor="import-google-location">Your managed locations</label>
                        <select
                          id="import-google-location"
                          className="form-control"
                          value={selectedGoogleLocation}
                          onChange={(event) => setSelectedGoogleLocation(event.target.value)}
                        >
                          <option value="">Select a Google location</option>
                          {googleLocations.map(location => (
                            <option key={`${location.accountName}/${location.name}`} value={location.name}>
                              {location.title || location.name}{location.address ? ` — ${location.address}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <p style={{ color: 'var(--color-text-muted)', marginBottom: 16 }}>
                        No managed locations were found for this Google account. Check your account permissions and Google Business Profile API access.
                      </p>
                    )}
                    <div className="modal-footer">
                      <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleImportGoogleLocation}
                        disabled={!selectedGoogleLocation || importingLocation}
                      >
                        {importingLocation ? 'Adding location...' : 'Add selected location'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Business Details Modal ─────────────────────────────────────────── */}
      {detailsBiz && (
        <div className="modal-overlay" onClick={() => setDetailsBiz(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h3 className="modal-title">Business Profile Details</h3>
              <button className="modal-close" onClick={() => setDetailsBiz(null)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ background: 'var(--color-surface2)', padding: 18, borderRadius: 10, border: '1px solid var(--color-border)', marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-text)' }}>
                    {detailsBiz.businessName}
                  </h3>
                  <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 2 }}>
                    {detailsBiz.category || 'General Business'}
                  </div>
                </div>
                <span className={`badge badge-${detailsBiz.status}`}>{detailsBiz.status}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--color-text-muted)' }}>
                {detailsBiz.address ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <MapPin size={14} color="var(--color-primary)" />
                    <span>{detailsBiz.address}</span>
                  </div>
                ) : null}
                {detailsBiz.phone ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Phone size={14} color="var(--color-primary)" />
                    <span>{detailsBiz.phone}</span>
                  </div>
                ) : null}
                {detailsBiz.website ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Globe size={14} color="var(--color-primary)" />
                    <a href={detailsBiz.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'underline' }}>
                      {detailsBiz.website}
                    </a>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Quick Stats Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
              <div style={{ background: 'var(--color-surface2)', padding: 14, borderRadius: 8, textAlign: 'center', border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-warning)' }}>
                  ★ {detailsBiz.reviewStats?.avgRating || '—'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>Average Rating</div>
              </div>
              <div style={{ background: 'var(--color-surface2)', padding: 14, borderRadius: 8, textAlign: 'center', border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)' }}>
                  {detailsBiz.reviewStats?.totalReviews || 0}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>Total Reviews</div>
              </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--color-text-dim)', marginBottom: 20 }}>
              Google Business Profile: {detailsBiz.googleLocationTitle || 'Not linked'}
              <br />
              Added on: {new Date(detailsBiz.createdAt).toLocaleDateString()}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const b = detailsBiz;
                  setDetailsBiz(null);
                  openEdit(b);
                }}
              >
                <Edit2 size={13} /> Edit
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDetailsBiz(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete Confirmation Modal ──────────────────────────────────────── */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={18} /> Delete Business
              </h3>
              <button className="modal-close" onClick={() => setDeleteTarget(null)}>
                <X size={16} />
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--color-text)', marginBottom: 12 }}>
              Are you sure you want to delete <strong>"{deleteTarget.businessName}"</strong>?
            </p>
            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', marginBottom: 20 }}>
              This will permanently delete this business and all of its associated reviews and AI reply drafts from MongoDB. This action cannot be undone.
            </p>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Yes, Delete Business'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── AI Response Settings Modal ─────────────────────────────────────── */}
      {settingsBiz && (
        <div className="modal-overlay" onClick={() => setSettingsBiz(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">AI Reply Settings</h3>
                <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>{settingsBiz.businessName}</p>
              </div>
              <button className="modal-close" onClick={() => setSettingsBiz(null)}>
                <X size={16} />
              </button>
            </div>

            {loadingSettings ? (
              <Spinner />
            ) : (
              <form onSubmit={handleSaveSettings}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Voice Tone</label>
                    <select
                      className="form-control"
                      value={settingsForm.tone}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, tone: e.target.value }))}
                    >
                      <option value="professional">Professional (Courteous & balanced)</option>
                      <option value="friendly">Friendly (Warm & enthusiastic)</option>
                      <option value="formal">Formal (Elevated & dignified)</option>
                      <option value="casual">Casual (Modern & upbeat)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>AI Model</label>
                    <select
                      className="form-control"
                      value={settingsForm.aiModel}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, aiModel: e.target.value }))}
                    >
                      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fastest)</option>
                      <option value="gemini-3.5-flash">Gemini 3.5 Flash (Balanced)</option>
                      <option value="gpt-4o-mini">OpenAI GPT-4o Mini</option>
                      <option value="gpt-4o">OpenAI GPT-4o</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Response Language</label>
                    <select
                      className="form-control"
                      value={settingsForm.language}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, language: e.target.value }))}
                    >
                      <option value="en">English</option>
                      <option value="es">Spanish (Español)</option>
                      <option value="fr">French (Français)</option>
                      <option value="de">German (Deutsch)</option>
                      <option value="ur">Urdu (اردو)</option>
                      <option value="ar">Arabic (العربية)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Max Reply Length ({settingsForm.maxReplyLength} chars)</label>
                    <input
                      type="range"
                      min="150"
                      max="600"
                      step="50"
                      value={settingsForm.maxReplyLength}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, maxReplyLength: parseInt(e.target.value) }))}
                      style={{ width: '100%', marginTop: 8 }}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ background: 'var(--color-surface2)', padding: 12, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={settingsForm.autoReplyEnabled}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, autoReplyEnabled: e.target.checked }))}
                      style={{ width: 16, height: 16 }}
                    />
                    <div>
                      <strong style={{ fontSize: 13, color: 'var(--color-text)' }}>Automated AI Drafts</strong>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                        Automatically generate AI draft replies as soon as new reviews arrive
                      </div>
                    </div>
                  </label>
                </div>

                <div className="form-group">
                  <label>Custom Brand Instructions (Optional)</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="e.g. Always mention our complimentary parking. For 1-2 star reviews, invite them to email manager@ourbiz.com."
                    value={settingsForm.customInstructions}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, customInstructions: e.target.value }))}
                  />
                  <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>
                    These guidelines are injected into the AI context for this business.
                  </div>
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setSettingsBiz(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                    {savingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ─── Google Business Profile Modal ──────────────────────────────────── */}
      {googleBiz && (
        <div className="modal-overlay" onClick={() => setGoogleBiz(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h3 className="modal-title">Google Business Profile</h3>
              <button className="modal-close" onClick={() => setGoogleBiz(null)}>
                <X size={16} />
              </button>
            </div>

            {loadingGoogle ? (
              <Spinner />
            ) : (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20, background: 'var(--color-surface2)', padding: 16, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                  <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'rgba(124, 108, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-primary)' }}>
                    <Globe size={22} />
                  </div>
                  <div>
                    <h4 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{googleBiz.businessName}</h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`badge badge-${googleStatus?.connected ? 'approved' : 'pending'}`}>
                        {googleStatus?.connected ? 'Connected' : 'Disconnected'}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        Profile location: {googleStatus?.locationName || 'Not linked'}
                      </span>
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 20, lineHeight: 1.6 }}>
                  Connect the Google account that manages this business, then select its verified Business Profile location. Reviews and approved replies will use that authorized location.
                </p>
                {googleStatus?.connected && (
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: -12, marginBottom: 16 }}>
                    Disconnecting revokes this Google account for all of your linked business locations.
                  </p>
                )}

                {googleStatus?.connected && (
                  <div style={{ marginBottom: 20 }}>
                    <label className="form-label" htmlFor="google-location-select">Managed Google location</label>
                    <select
                      id="google-location-select"
                      className="form-input"
                      value={selectedGoogleLocation}
                      onChange={(event) => setSelectedGoogleLocation(event.target.value)}
                    >
                      <option value="">Select a Google Business Profile location</option>
                      {googleLocations.map(location => (
                        <option key={location.name} value={location.name}>
                          {location.title || location.name}{location.address ? ` — ${location.address}` : ''}
                        </option>
                      ))}
                    </select>
                    {googleLocations.length === 0 && (
                      <p style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-muted)' }}>
                        No managed locations were returned for this Google account. Verify your account permissions and Business Profile API access.
                      </p>
                    )}
                    <button
                      className="btn btn-primary"
                      style={{ marginTop: 10 }}
                      onClick={handleSelectGoogleLocation}
                      disabled={loadingGoogle || !selectedGoogleLocation}
                    >
                      Link selected location
                    </button>
                    {googleStatus.locationLinked && (
                      <p style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-muted)' }}>
                        Linked: {googleStatus.locationName}
                        {googleStatus.lastSyncedAt && ` · Last synced ${new Date(googleStatus.lastSyncedAt).toLocaleString()}`}
                      </p>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  {googleStatus?.connected ? (
                    <button className="btn btn-danger" onClick={handleDisconnectGoogle} disabled={loadingGoogle}>
                      Disconnect Google account
                    </button>
                  ) : (
                    <button className="btn btn-primary" onClick={handleConnectGoogle} disabled={loadingGoogle}>
                      <CheckCircle2 size={14} /> Connect Google Profile
                    </button>
                  )}
                  <button className="btn btn-secondary" onClick={() => setGoogleBiz(null)}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BusinessesPage;
