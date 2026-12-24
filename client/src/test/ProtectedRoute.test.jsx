import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth()
}));

const renderWithRoutes = (roles) =>
  render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute roles={roles}>
              <div>Secret Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );

describe('ProtectedRoute component', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it('renders Spinner while auth state is loading', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: true });
    const { container } = renderWithRoutes();
    expect(container.querySelector('.spinner')).toBeInTheDocument();
  });

  it('redirects to /login when user is not authenticated', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    renderWithRoutes();
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('redirects to /dashboard when user lacks required role', () => {
    mockUseAuth.mockReturnValue({ user: { name: 'Alice', role: 'user' }, loading: false });
    renderWithRoutes(['admin']);
    expect(screen.getByText('Dashboard Screen')).toBeInTheDocument();
  });

  it('renders children when user is authenticated and has allowed role', () => {
    mockUseAuth.mockReturnValue({ user: { name: 'Admin', role: 'admin' }, loading: false });
    renderWithRoutes(['admin']);
    expect(screen.getByText('Secret Content')).toBeInTheDocument();
  });
});
