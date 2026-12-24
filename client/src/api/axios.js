import axios from 'axios';

// Create an axios instance configured for secure HttpOnly cookie authentication
const api = axios.create({
  baseURL: '/api', // Vite proxy forwards /api to http://localhost:5000/api
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest' // Helps defend against CSRF
  },
  withCredentials: true // Crucial: Automatically attach and receive HttpOnly cookies
});

// Response interceptor: Handle unauthenticated responses cleanly
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // If 401 unauthorized, clear cached user profile and redirect if on a protected route
    if (error.response?.status === 401) {
      localStorage.removeItem('rp_user');
      // Do not redirect if we are simply probing /auth/me on page load, or already on auth pages
      const isAuthCheck = error.config?.url?.includes('/auth/me');
      const isAuthPage = window.location.pathname === '/login' || window.location.pathname === '/register';
      if (!isAuthCheck && !isAuthPage) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
