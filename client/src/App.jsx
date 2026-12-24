import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';

// Pages
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import Spinner from './components/Spinner';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const BusinessesPage = lazy(() => import('./pages/BusinessesPage'));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));

// Layout wrapper for authenticated pages
const AppLayout = ({ children, title, subtitle }) => (
  <div className="app-layout">
    <Sidebar />
    <div className="main-content">
      <TopBar title={title} subtitle={subtitle} />
      <div className="page">{children}</div>
    </div>
  </div>
);

const App = () => (
  <AuthProvider>
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: '#22263a', color: '#e8eaf0', border: '1px solid #2e3248', fontSize: '13px' },
          success: { iconTheme: { primary: '#00d4aa', secondary: '#22263a' } },
          error: { iconTheme: { primary: '#ff4d6a', secondary: '#22263a' } },
        }}
      />
      <Suspense fallback={<Spinner />}>
        <Routes>
        {/* Public */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* Protected */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <AppLayout title="Dashboard" subtitle="Welcome back to ReviewPilot">
              <DashboardPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        <Route path="/businesses" element={
          <ProtectedRoute>
            <AppLayout title="Businesses" subtitle="Manage your Google Business Profiles">
              <BusinessesPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        <Route path="/reviews" element={
          <ProtectedRoute>
            <AppLayout title="Reviews" subtitle="Manage and respond to customer reviews">
              <ReviewsPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        <Route path="/notifications" element={
          <ProtectedRoute>
            <AppLayout title="Notifications" subtitle="Your activity and alerts">
              <NotificationsPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        <Route path="/analytics" element={
          <ProtectedRoute>
            <AppLayout title="Analytics" subtitle="Review insights and performance">
              <AnalyticsPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        <Route path="/audit-logs" element={
          <ProtectedRoute roles={['admin']}>
            <AppLayout title="Audit Logs" subtitle="Security and operational activity">
              <AuditLogsPage />
            </AppLayout>
          </ProtectedRoute>
        } />
        {/* Fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
