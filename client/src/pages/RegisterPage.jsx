import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const RegisterPage = () => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    agreeTerms: false
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isDuplicateEmail, setIsDuplicateEmail] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  // Evaluate password strength dynamically
  const strength = useMemo(() => {
    const pwd = form.password;
    const checks = {
      length: pwd.length >= 6,
      hasUpper: /[A-Z]/.test(pwd),
      hasLower: /[a-z]/.test(pwd),
      hasNumber: /[0-9]/.test(pwd),
      hasSpecial: /[^A-Za-z0-9]/.test(pwd)
    };

    let score = 0;
    if (checks.length) score += 1;
    if (checks.hasUpper && checks.hasLower) score += 1;
    if (checks.hasNumber) score += 1;
    if (checks.hasSpecial) score += 1;

    let level = 'Too Short';
    let color = 'var(--color-danger)';
    let width = '0%';

    if (pwd.length === 0) {
      level = 'Not Entered';
      width = '0%';
    } else if (score <= 1) {
      level = 'Weak';
      color = 'var(--color-danger)';
      width = '25%';
    } else if (score === 2) {
      level = 'Fair';
      color = 'var(--color-warning)';
      width = '50%';
    } else if (score === 3) {
      level = 'Good';
      color = '#ffd166';
      width = '75%';
    } else {
      level = 'Strong';
      color = 'var(--color-accent)';
      width = '100%';
    }

    return { score, level, color, width, checks };
  }, [form.password]);

  // Validation helpers
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isEmailValid = emailRegex.test(form.email.trim());
  const isPasswordMatch = form.password && form.password === form.confirmPassword;
  const isFormValid =
    form.name.trim().length >= 2 &&
    isEmailValid &&
    form.password.length >= 6 &&
    isPasswordMatch &&
    form.agreeTerms;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));

    if (name === 'email') {
      setIsDuplicateEmail(false);
    }
    if (error) setError('');
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsDuplicateEmail(false);

    // Frontend validations
    if (!form.name.trim()) {
      return setError('Please enter your full name');
    }
    if (!isEmailValid) {
      return setError('Please enter a valid email address');
    }
    if (form.password.length < 6) {
      return setError('Password must be at least 6 characters');
    }
    if (form.password !== form.confirmPassword) {
      return setError('Passwords do not match');
    }
    if (!form.agreeTerms) {
      return setError('You must agree to the Terms and Conditions to create an account');
    }

    setLoading(true);

    try {
      await register(form.name.trim(), form.email.trim().toLowerCase(), form.password);
      toast.success('Account created successfully! Welcome to ReviewPilot 🎉');
      navigate('/dashboard');
    } catch (err) {
      const serverMsg = err.response?.data?.message 
        || (err.response?.data?.errors && err.response.data.errors[0]?.msg)
        || '';

      const isProxyError = err.response?.status === 500 && typeof err.response?.data === 'string' && (err.response.data.includes('proxy error') || err.response.data.includes('ECONNREFUSED'));
      const isConnectionRefused = !err.response || err.message?.includes('Network Error') || err.code === 'ECONNREFUSED' || isProxyError;

      if (
        serverMsg.toLowerCase().includes('already registered') ||
        serverMsg.toLowerCase().includes('already in use')
      ) {
        setIsDuplicateEmail(true);
        setError('This email address is already registered. Please sign in below or use a different email.');
      } else if (err.response?.status === 503 || serverMsg.toLowerCase().includes('whitelist') || serverMsg.toLowerCase().includes('mongodb')) {
        setError(serverMsg || 'Database connection is temporarily unavailable. Please verify MongoDB Atlas IP whitelist.');
      } else if (isConnectionRefused) {
        setError('Cannot reach ReviewPilot API on port 5000. Please ensure the backend server is running (npm run server).');
      } else {
        setError(serverMsg || 'Registration failed. Please check your information and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-wide">
        {/* Brand Logo Header */}
        <div className="auth-logo">
          <h1>ReviewPilot</h1>
          <p>AI-Powered Google Business Review Management</p>
        </div>

        <h2>Create your account</h2>

        {/* Global Error Banner */}
        {error && (
          <div className="alert alert-error">
            <span>⚠️</span>
            <div style={{ flex: 1 }}>{error}</div>
          </div>
        )}

        {/* Duplicate Email Suggestion */}
        {isDuplicateEmail && (
          <div
            style={{
              background: 'rgba(108,99,255,0.1)',
              border: '1px solid var(--color-primary)',
              borderRadius: 'var(--radius-sm)',
              padding: '12px 14px',
              marginBottom: 16,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <span>Already have an account with this email?</span>
            <Link
              to="/login"
              style={{
                color: 'var(--color-primary)',
                fontWeight: 600,
                textDecoration: 'underline'
              }}
            >
              Sign In →
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Full Name */}
          <div className="form-group">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              type="text"
              name="name"
              className="form-control"
              placeholder="e.g. Sarah Jenkins"
              value={form.name}
              onChange={handleChange}
              onBlur={() => handleBlur('name')}
              autoComplete="name"
              required
            />
            {touched.name && form.name.trim().length > 0 && form.name.trim().length < 2 && (
              <div className="field-hint-error">Name must be at least 2 characters</div>
            )}
          </div>

          {/* Email Address */}
          <div className="form-group">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              name="email"
              className="form-control"
              placeholder="you@company.com"
              value={form.email}
              onChange={handleChange}
              onBlur={() => handleBlur('email')}
              autoComplete="email"
              required
            />
            {touched.email && form.email && !isEmailValid && (
              <div className="field-hint-error">Please enter a valid email format (name@example.com)</div>
            )}
            {touched.email && isEmailValid && !isDuplicateEmail && (
              <div className="field-hint-success">✓ Valid email format</div>
            )}
          </div>

          {/* Password & Confirm Password Row */}
          <div className="form-row">
            {/* Password */}
            <div className="form-group">
              <label htmlFor="reg-password">Password</label>
              <div className="input-with-action">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  className="form-control"
                  placeholder="Min. 6 chars"
                  value={form.password}
                  onChange={handleChange}
                  onBlur={() => handleBlur('password')}
                  autoComplete="new-password"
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

            {/* Confirm Password */}
            <div className="form-group">
              <label htmlFor="reg-confirm-password">Confirm Password</label>
              <div className="input-with-action">
                <input
                  id="reg-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  className="form-control"
                  placeholder="Repeat password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  onBlur={() => handleBlur('confirmPassword')}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="input-toggle-btn"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? '👁️' : '👁️‍🗨️'}
                </button>
              </div>
            </div>
          </div>

          {/* Confirm Password Feedback */}
          {touched.confirmPassword && form.confirmPassword && (
            <div style={{ marginTop: -10, marginBottom: 12 }}>
              {isPasswordMatch ? (
                <div className="field-hint-success">✓ Passwords match</div>
              ) : (
                <div className="field-hint-error">Passwords do not match</div>
              )}
            </div>
          )}

          {/* Password Strength Indicator */}
          {form.password.length > 0 && (
            <div className="strength-wrapper" style={{ marginBottom: 18 }}>
              <div className="strength-meta">
                <span className="strength-meta-label">Password Strength:</span>
                <span className="strength-level" style={{ color: strength.color }}>
                  {strength.level}
                </span>
              </div>
              <div className="strength-track">
                <div
                  className="strength-fill"
                  style={{ width: strength.width, background: strength.color }}
                />
              </div>
              <div className="strength-checks">
                <div className={`strength-check-item ${strength.checks.length ? 'passed' : 'failed'}`}>
                  <span>{strength.checks.length ? '✓' : '•'}</span> At least 6 characters
                </div>
                <div
                  className={`strength-check-item ${
                    strength.checks.hasUpper && strength.checks.hasLower ? 'passed' : 'failed'
                  }`}
                >
                  <span>{strength.checks.hasUpper && strength.checks.hasLower ? '✓' : '•'}</span> Upper & lowercase
                </div>
                <div className={`strength-check-item ${strength.checks.hasNumber ? 'passed' : 'failed'}`}>
                  <span>{strength.checks.hasNumber ? '✓' : '•'}</span> Contains a number
                </div>
                <div className={`strength-check-item ${strength.checks.hasSpecial ? 'passed' : 'failed'}`}>
                  <span>{strength.checks.hasSpecial ? '✓' : '•'}</span> Special symbol (!@#$)
                </div>
              </div>
            </div>
          )}

          {/* Terms and Conditions Checkbox */}
          <div className="form-group" style={{ marginTop: 14, marginBottom: 20 }}>
            <div className="auth-checkbox-group">
              <input
                type="checkbox"
                name="agreeTerms"
                checked={form.agreeTerms}
                onChange={handleChange}
                required
              />
              <span>
                I agree to ReviewPilot's{' '}
                <button
                  type="button"
                  className="auth-link"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowTermsModal(true);
                  }}
                >
                  Terms of Service & Privacy Policy
                </button>
              </span>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={loading || !isFormValid}
            style={{ height: 44, fontSize: 15 }}
          >
            {loading ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span
                  className="spinner"
                  style={{ width: 16, height: 16, borderWidth: 2 }}
                />
                Creating Account...
              </span>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        {/* Footer Link to Login */}
        <div className="auth-footer">
          Already have an account?{' '}
          <Link to="/login" style={{ fontWeight: 600 }}>
            Sign In
          </Link>
        </div>
      </div>

      {/* Terms and Conditions Modal */}
      {showTermsModal && (
        <div className="modal-overlay" onClick={() => setShowTermsModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Terms of Service & Privacy Policy</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowTermsModal(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ maxHeight: 380, overflowY: 'auto', fontSize: 13, lineHeight: 1.7, color: 'var(--color-text-muted)' }}>
              <h4 style={{ color: 'var(--color-text)', marginBottom: 6 }}>1. ReviewPilot Service</h4>
              <p style={{ marginBottom: 14 }}>
                ReviewPilot provides AI-assisted Google Business Profile review response drafting and sentiment analytics.
                By registering, you confirm that you have authorization to manage review responses on behalf of your connected businesses.
              </p>

              <h4 style={{ color: 'var(--color-text)', marginBottom: 6 }}>2. Security & Credentials</h4>
              <p style={{ marginBottom: 14 }}>
                ReviewPilot uses industry-standard bcrypt password hashing and secure, HttpOnly browser session cookies.
                Passwords and security tokens are never stored in plaintext or readable browser storage.
              </p>

              <h4 style={{ color: 'var(--color-text)', marginBottom: 6 }}>3. Privacy & Google Data</h4>
              <p style={{ marginBottom: 14 }}>
                We respect your customer data and confidentiality. Connected business reviews and drafted responses are never sold to third parties or used for external training sets without permission.
              </p>

              <h4 style={{ color: 'var(--color-text)', marginBottom: 6 }}>4. Human-in-the-Loop AI</h4>
              <p>
                All AI-generated replies remain in draft status until reviewed and explicitly approved by an authorized business user.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setForm((prev) => ({ ...prev, agreeTerms: true }));
                  setShowTermsModal(false);
                }}
              >
                Accept & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegisterPage;
