import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../components/Sidebar';

const mockUseAuth = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate
  };
});

describe('Sidebar component', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
    mockNavigate.mockReset();
  });

  it('renders standard navigation links and hides Audit Logs for regular users', () => {
    mockUseAuth.mockReturnValue({
      user: { name: 'Sara', role: 'user' },
      logout: vi.fn()
    });

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );

    expect(screen.getByText('ReviewPilot')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Businesses')).toBeInTheDocument();
    expect(screen.getByText('Reviews')).toBeInTheDocument();
    expect(screen.getByText('Notifications')).toBeInTheDocument();
    expect(screen.getByText('Analytics')).toBeInTheDocument();
    expect(screen.queryByText('Audit Logs')).not.toBeInTheDocument();
    expect(screen.getByText('Sara')).toBeInTheDocument();
  });

  it('shows Audit Logs link for admin users', () => {
    mockUseAuth.mockReturnValue({
      user: { name: 'Admin User', role: 'admin' },
      logout: vi.fn()
    });

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );

    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
  });

  it('calls logout and navigates to /login when Sign out is clicked', async () => {
    const logout = vi.fn();
    mockUseAuth.mockReturnValue({
      user: { name: 'Sara', role: 'user' },
      logout
    });

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });
});
