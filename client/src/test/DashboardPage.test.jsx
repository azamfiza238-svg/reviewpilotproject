import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardPage from '../pages/DashboardPage';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../api/axios', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args)
  }
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Owner', role: 'user' } })
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

describe('DashboardPage Google Business Profile connection status', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('displays Connected status, location title, last sync time, and Sync/Disconnect/Manage actions', async () => {
    mockGet.mockImplementation((url) => {
      if (url.startsWith('/businesses')) {
        return Promise.resolve({
          data: {
            googleAccountConnected: true,
            data: [
              {
                _id: 'b1',
                businessName: 'Espresso Hub',
                googleConnected: true,
                googleLocationTitle: 'Espresso Hub Downtown',
                googleLastSyncedAt: '2026-12-20T10:00:00.000Z',
                googleSyncStatus: 'synced',
                reviewStats: { avgRating: 4.8, totalReviews: 12 }
              }
            ],
            pagination: { total: 1 }
          }
        });
      }
      if (url.startsWith('/reviews')) {
        return Promise.resolve({ data: { data: [], pagination: { total: 0 } } });
      }
      return Promise.resolve({ data: { data: { totalBusinesses: 1, totalReviews: 0 } } });
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Espresso Hub')).toBeInTheDocument());
    expect(screen.getAllByText('Connected').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Location: Espresso Hub Downtown/i)).toBeInTheDocument();
    expect(screen.getByText(/Last Sync:/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sync$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Disconnect$/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Manage/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('displays Not Connected status and Connect actions when Google is not linked', async () => {
    mockGet.mockImplementation((url) => {
      if (url.startsWith('/businesses')) {
        return Promise.resolve({
          data: {
            googleAccountConnected: false,
            data: [
              {
                _id: 'b2',
                businessName: 'Bakery Corner',
                googleConnected: false,
                reviewStats: { avgRating: 0, totalReviews: 0 }
              }
            ],
            pagination: { total: 1 }
          }
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Bakery Corner')).toBeInTheDocument());
    expect(screen.getAllByText('Not Connected').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /^Connect$/i })).toBeInTheDocument();
  });
});
