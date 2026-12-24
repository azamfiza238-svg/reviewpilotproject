import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';

const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('verifying'); // verifying | success | error
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token in URL.');
      return;
    }

    let isMounted = true;
    const verify = async () => {
      try {
        const res = await api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`);
        if (isMounted) {
          setStatus('success');
          setMessage(res.data?.message || 'Your email has been verified!');
        }
      } catch (err) {
        if (isMounted) {
          setStatus('error');
          setMessage(err.response?.data?.message || 'Invalid or expired verification token.');
        }
      }
    };

    verify();
    return () => {
      isMounted = false;
    };
  }, [token]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: '#0f1221',
      color: '#e8eaf0'
    }}>
      <div style={{
        maxWidth: '420px',
        width: '100%',
        background: '#181b2c',
        border: '1px solid #2e3248',
        borderRadius: '14px',
        padding: '32px',
        textAlign: 'center'
      }}>
        <h2 style={{ marginTop: 0, color: status === 'error' ? '#ff4d6a' : '#00d4aa' }}>
          {status === 'verifying' ? 'Verifying Email...' : status === 'success' ? 'Email Verified' : 'Verification Failed'}
        </h2>
        <p style={{ color: '#b4b8cc', fontSize: '14px', lineHeight: 1.5 }}>{message}</p>
        {status !== 'verifying' && (
          <div style={{ marginTop: '24px', display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <Link
              to="/dashboard"
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                background: '#00d4aa',
                color: '#0f1221',
                fontWeight: 600,
                textDecoration: 'none',
                fontSize: '14px'
              }}
            >
              Go to Dashboard
            </Link>
            <Link
              to="/login"
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: '1px solid #2e3248',
                color: '#e8eaf0',
                textDecoration: 'none',
                fontSize: '14px'
              }}
            >
              Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
