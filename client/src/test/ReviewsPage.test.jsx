import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReviewsPage from '../pages/ReviewsPage';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../api/axios', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args)
  }
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

describe('ReviewsPage database fetching', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockGet.mockImplementation((url) => {
      if (url.startsWith('/businesses')) {
        return Promise.resolve({
          data: {
            data: [
              { _id: 'business-1', businessName: 'Harbor Cafe' },
              { _id: 'business-2', businessName: 'Market Bistro' }
            ]
          }
        });
      }
      return Promise.resolve({
        data: {
          data: [],
          pagination: { total: 0, pages: 1 },
          stats: { total: 0, avgRating: 0 }
        }
      });
    });
  });

  it('fetches existing reviews for the selected business from the database endpoint', async () => {
    const user = userEvent.setup();
    render(<ReviewsPage />);

    const businessSelect = await screen.findByRole('combobox', { name: 'Business to fetch reviews' });
    await user.selectOptions(businessSelect, 'business-1');
    await user.click(screen.getByRole('button', { name: 'Fetch Reviews' }));

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith(expect.stringMatching(/^\/reviews\?.*businessId=business-1/));
    });
    expect(await screen.findByText('No reviews found')).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();
    expect(screen.queryByText('LIVE DEMO MODE')).not.toBeInTheDocument();
  });
});
