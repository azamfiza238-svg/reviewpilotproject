import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import BusinessesPage from '../pages/BusinessesPage';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../api/axios', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args)
  }
}));

vi.mock('../api/realtime', () => ({
  subscribeToRealtime: () => () => {}
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate
  };
});

describe('BusinessesPage Fetch Reviews flow', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockNavigate.mockReset();
    mockGet.mockResolvedValue({ data: { data: [], pagination: { total: 0, pages: 1 } } });
  });

  it('validates empty input before calling backend', async () => {
    render(
      <MemoryRouter>
        <BusinessesPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Fetch Reviews/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /Fetch Reviews/i }));

    expect(screen.getByText(/Please enter a business name or Google Business Profile URL\./i)).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('submits business name/URL, calls /businesses/fetch-reviews, and navigates to /reviews?businessId=...', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Loaded 4 sample stored reviews for "Skyline Cafe".',
        data: {
          business: { _id: 'biz-99', businessName: 'Skyline Cafe' },
          reviews: []
        }
      }
    });

    render(
      <MemoryRouter>
        <BusinessesPage />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/Enter business name or Google Business Profile URL/i);
    await userEvent.type(input, 'Skyline Cafe');
    await userEvent.click(screen.getByRole('button', { name: /Fetch Reviews/i }));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/businesses/fetch-reviews', { businessInput: 'Skyline Cafe' })
    );
    expect(mockNavigate).toHaveBeenCalledWith('/reviews?businessId=biz-99');
  });
});
