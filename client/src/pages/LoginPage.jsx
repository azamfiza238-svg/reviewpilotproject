import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const LoginPage = () => {
  const [form, setForm] = useState({
    email: '',
    password: '',
    rememberMe: false
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot / Reset Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [devToken, setDevToken] = useState('');

  // Reset password step state
  const [isResetStep, setIsResetStep] = useState(false);
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const { login, forgotPassword, resetPassword } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.email.trim() || !form.password) {
      return setError('Please enter both email and password.');
    }

    setLoading(true);

    try {
      await login(form.email.trim(), form.password, form.rememberMe);
      toast.success('Welcome back to ReviewPilot!');
      navigate('/dashboard');
    } catch (err) {
      const serverMsg = err.response?.data?.message 
        || (err.response?.data?.errors && err.response.data.errors[0]?.msg)
        || '';

      const isProxyError = err.response?.status === 500 && typeof err.response?.data === 'string' && (err.response.data.includes('proxy error') || err.response.data.includes('ECONNREFUSED'));
      const isConnectionRefused = !err.response || err.message?.includes('Network Error') || err.code === 'ECONNREFUSED' || isProxyError;

      if (err.response?.status === 401 || serverMsg.toLowerCase().includes('invalid email or password')) {
        setError('Invalid email or password. Please verify your credentials or create a new account.');
      } else if (err.response?.status === 429) {
        setError(serverMsg || 'Too many login attempts. Please wait a few minutes before trying again.');
      } else if (err.response?.status === 503 || serverMsg.toLowerCase().includes('whitelist') || serverMsg.toLowerCase().includes('mongodb')) {
        setError(serverMsg || 'Database connection is temporarily unavailable. Please verify MongoDB Atlas IP whitelist.');
      } else if (isConnectionRefused) {
        setError('Cannot reach ReviewPilot API on port 5000. Please ensure the backend server is running (npm run server).');
      } else {
        setError(serverMsg || 'Authentication failed. Please check your network connection and verify backend is running on port 5000.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Handle requesting a reset token
  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotMessage('');
    setDevToken('');

    if (!forgotEmail.trim()) {
      return setForgotError('Please enter your email address.');
    }

    setForgotLoading(true);

    try {
      const res = await forgotPassword(forgotEmail.trim());
      setForgotMessage(res.message || 'If an account exists with that email, instructions have been sent.');

      if (res.devResetToken) {
        setDevToken(res.devResetToken);
        setResetTokenInput(res.devResetToken);
      }
    } catch (err) {
      setForgotError(err.response?.data?.message || 'Failed to request password reset. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Handle resetting password with token
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotMessage('');

    if (!resetTokenInput.trim()) {
      return setForgotError('Please enter the reset token.');
    }
    if (newPassword.length < 6) {
      return setForgotError('New password must be at least 6 characters.');
    }
    if (newPassword !== confirmNewPassword) {
      return setForgotError('Passwords do not match.');
    }

    setResetLoading(true);

    try {
      await resetPassword(resetTokenInput.trim(), newPassword);
      toast.success('Password reset successfully! Redirecting to dashboard...');
      setShowForgotModal(false);
      navigate('/dashboard');
    } catch (err) {
      setForgotError(err.response?.data?.message || 'Failed to reset password. Token may be invalid or expired.');
    } finally {
      setResetLoading(false);
    }
  };

  const closeForgotModal = () => {
    setShowForgotModal(false);
    setForgotEmail('');
    setForgotMessage('');
    setForgotError('');
    setDevToken('');
    setIsResetStep(false);
    setResetTokenInput('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* Brand Logo Header */}
        <div className="auth-logo">
          <h1>ReviewPilot</h1>
          <p>AI-Powered Google Business Review Management</p>
        </div>

        <h2>Sign in to your account</h2>

        {/* Global Error Alert Banner */}
        {error && (
          <div className="alert alert-error">
            <span>⚠️</span>
            <div style={{ flex: 1 }}>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Email Address */}
          <div className="form-group">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              name="email"
              className="form-control"
              placeholder="you@company.com"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
            />
          </div>

          {/* Password */}
          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <div className="input-with-action">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                className="form-control"
                placeholder="Enter your password"
                value={form.password}
                onChange={handleChange}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="input-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                title={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
          </div>

          {/* Remember Me & Forgot Password Row */}
          <div className="auth-extra-row">
            <label className="auth-checkbox-group" style={{ margin: 0 }}>
              <input
                type="checkbox"
                name="rememberMe"
                checked={form.rememberMe}
                onChange={handleChange}
              />
              <span>Remember me</span>
            </label>

            <button
              type="button"
              className="auth-link"
              onClick={() => {
                setForgotEmail(form.email || '');
                setShowForgotModal(true);
              }}
            >
              Forgot password?
            </button>
          </div>

          {/* Sign In Submit Button */}
          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={loading}
            style={{ height: 44, fontSize: 15 }}
          >
            {loading ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span
                  className="spinner"
                  style={{ width: 16, height: 16, borderWidth: 2 }}
                />
                Signing In...
              </span>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        {/* Footer Link to Register */}
        <div className="auth-footer">
          Don't have an account?{' '}
          <Link to="/register" style={{ fontWeight: 600 }}>
            Create one
          </Link>
        </div>
      </div>

      {/* Forgot / Reset Password Modal */}
      {showForgotModal && (
        <div className="modal-overlay" onClick={closeForgotModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {isResetStep ? 'Reset Your Password' : 'Forgot Password'}
              </h3>
              <button type="button" className="modal-close" onClick={closeForgotModal}>
                ✕
              </button>
            </div>

            {forgotError && (
              <div className="alert alert-error" style={{ marginBottom: 16 }}>
                <span>⚠️</span>
                <div>{forgotError}</div>
              </div>
            )}

            {forgotMessage && (
              <div className="alert alert-success" style={{ marginBottom: 16 }}>
                <span>✓</span>
                <div>{forgotMessage}</div>
              </div>
            )}

            {!isResetStep ? (
              // Step 1: Request Reset Token
              <form onSubmit={handleForgotSubmit}>
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginBottom: 16 }}>
                  Enter your registered email address. We will verify your account and provide password reset instructions.
                </p>

                <div className="form-group">
                  <label htmlFor="forgot-email">Account Email</label>
                  <input
                    id="forgot-email"
                    type="email"
                    className="form-control"
                    placeholder="you@company.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                  />
                </div>

                {devToken && (
                  <div
                    style={{
                      background: 'rgba(0,212,170,0.08)',
                      border: '1px solid var(--color-accent)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '12px 14px',
                      marginBottom: 16,
                      fontSize: 12
                    }}
                  >
                    <div style={{ fontWeight: 600, color: 'var(--color-accent)', marginBottom: 4 }}>
                      🔑 Local Development Token Generated:
                    </div>
                    <code
                      style={{
                        display: 'block',
                        background: 'var(--color-surface2)',
                        padding: '6px 8px',
                        borderRadius: 4,
                        wordBreak: 'break-all',
                        color: 'var(--color-text)',
                        marginBottom: 8
                      }}
                    >
                      {devToken}
                    </code>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setIsResetStep(true)}
                    >
                      Continue to Set New Password →
                    </button>
                  </div>
                )}

                <div className="modal-footer" style={{ marginTop: 20 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsResetStep(true)}
                  >
                    Already have a token?
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={forgotLoading}
                  >
                    {forgotLoading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            ) : (
              // Step 2: Set New Password with Token
              <form onSubmit={handleResetSubmit}>
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginBottom: 16 }}>
                  Enter the reset token along with your new secure password.
                </p>

                <div className="form-group">
                  <label htmlFor="reset-token">Reset Token</label>
                  <input
                    id="reset-token"
                    type="text"
                    className="form-control"
                    placeholder="Paste your 64-character reset token"
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="reset-new-pwd">New Password</label>
                  <div className="input-with-action">
                    <input
                      id="reset-new-pwd"
                      type={showResetPassword ? 'text' : 'password'}
                      className="form-control"
                      placeholder="Min. 6 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="input-toggle-btn"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      tabIndex={-1}
                    >
                      {showResetPassword ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="reset-confirm-pwd">Confirm New Password</label>
                  <input
                    id="reset-confirm-pwd"
                    type={showResetPassword ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Repeat new password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />
                </div>

                <div className="modal-footer" style={{ marginTop: 20 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsResetStep(false)}
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={resetLoading}
                  >
                    {resetLoading ? 'Resetting...' : 'Reset Password & Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
