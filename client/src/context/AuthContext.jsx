import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  // Load cached user profile for fast initial paint
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('rp_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  // On initial mount, verify authentication status with backend via HttpOnly cookie
  useEffect(() => {
    let isMounted = true;

    const verifySession = async () => {
      try {
        const res = await api.get('/auth/me');
        if (isMounted && res.data?.data) {
          setUser(res.data.data);
          localStorage.setItem('rp_user', JSON.stringify(res.data.data));
        }
      } catch {
        // If cookie is missing or invalid, clear cached profile
        if (isMounted) {
          setUser(null);
          localStorage.removeItem('rp_user');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    verifySession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Secure login: credentials are exchanged, cookie is set automatically
  const login = async (email, password, rememberMe = false) => {
    const res = await api.post('/auth/login', { email, password, rememberMe });
    const userData = res.data.data;
    localStorage.setItem('rp_user', JSON.stringify(userData));
    setUser(userData);
    return res.data;
  };

  // Secure registration: account is created, cookie is set automatically
  const register = async (name, email, password) => {
    const res = await api.post('/auth/register', { name, email, password });
    const userData = res.data.data;
    localStorage.setItem('rp_user', JSON.stringify(userData));
    setUser(userData);
    return res.data;
  };

  // Logout: backend clears HttpOnly cookie, frontend clears state
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.error('Logout request error:', err);
    } finally {
      localStorage.removeItem('rp_user');
      setUser(null);
    }
  };

  // Forgot password request
  const forgotPassword = async (email) => {
    const res = await api.post('/auth/forgot-password', { email });
    return res.data;
  };

  // Reset password request
  const resetPassword = async (token, newPassword) => {
    const res = await api.post('/auth/reset-password', { token, newPassword });
    if (res.data?.data) {
      localStorage.setItem('rp_user', JSON.stringify(res.data.data));
      setUser(res.data.data);
    }
    return res.data;
  };

  // Update profile in state
  const updateUser = (newUserData) => {
    const updated = { ...user, ...newUserData };
    localStorage.setItem('rp_user', JSON.stringify(updated));
    setUser(updated);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        forgotPassword,
        resetPassword,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
