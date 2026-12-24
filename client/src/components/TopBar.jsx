import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bell, User, Lock, Sparkles, X } from 'lucide-react';
import api from '../api/axios';
import { subscribeToRealtime } from '../api/realtime';
import { useAuth } from '../context/AuthContext';

const TopBar = ({ title, subtitle }) => {
  const [unread, setUnread] = useState(0);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'password'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);

  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  const fetchUnread = useCallback(async () => {
    try {
      const res = await api.get('/notifications?isRead=false&limit=1');
      setUnread(res.data.unreadCount || 0);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchUnread();
      setName(user.name || '');
      setEmail(user.email || '');
    }
  }, [user, fetchUnread]);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeToRealtime((eventType) => {
      if (eventType === 'notification.created') fetchUnread();
    });
  }, [user, fetchUnread]);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/auth/profile', { name, email });
      updateUser(res.data.data);
      toast.success('Profile updated successfully!');
      setShowProfileModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      return toast.error('New passwords do not match');
    }
    if (newPassword.length < 6) {
      return toast.error('Password must be at least 6 characters');
    }
    setSaving(true);
    try {
      await api.put('/auth/change-password', { currentPassword, newPassword });
      toast.success('Password changed successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowProfileModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-title">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="topbar-actions">
          {/* Live system status pill */}
          <div className="status-pill" title={apiOnline ? 'ReviewPilot API & AI are operational' : 'ReviewPilot API offline'}>
            <span className={`status-dot ${apiOnline ? 'online' : 'offline'}`} />
            <span className="status-label">
              <Sparkles size={12} className="inline-icon" /> AI Engine Active
            </span>
          </div>

          <button className="notif-btn" onClick={() => navigate('/notifications')} title="Notifications">
            <Bell size={18} />
            {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
          </button>

          {/* User profile button */}
          {user && (
            <button
              onClick={() => setShowProfileModal(true)}
              className="topbar-avatar-btn"
              title="My Account Settings"
            >
              {user.name?.charAt(0).toUpperCase()}
            </button>
          )}
        </div>
      </header>

      {/* User Account / Profile Modal */}
      {showProfileModal && (
        <div className="modal-overlay" onClick={() => setShowProfileModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 className="modal-title">Account Settings</h3>
              <button className="modal-close" onClick={() => setShowProfileModal(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Tab switch */}
            <div className="tab-group" style={{ marginBottom: 20 }}>
              <button
                className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                <User size={15} />
                Profile Info
              </button>
              <button
                className={`tab-btn ${activeTab === 'password' ? 'active' : ''}`}
                onClick={() => setActiveTab('password')}
              >
                <Lock size={15} />
                Change Password
              </button>
            </div>

            {activeTab === 'profile' ? (
              <form onSubmit={handleUpdateProfile}>
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>System Role</label>
                  <input
                    type="text"
                    className="form-control"
                    value={user?.role || 'user'}
                    disabled
                    style={{ opacity: 0.6 }}
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowProfileModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleChangePassword}>
                <div className="form-group">
                  <label>Current Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>New Password (min. 6 characters)</label>
                  <input
                    type="password"
                    className="form-control"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    required
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowProfileModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default TopBar;
