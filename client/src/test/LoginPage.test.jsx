import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';

const mockLogin = vi.fn();
const mockForgotPassword = vi.fn();
const mockResetPassword = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    forgotPassword: mockForgotPassword,
    resetPassword: mockResetPassword
  })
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

describe('LoginPage component', () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockForgotPassword.mockReset();
    mockResetPassword.mockReset();
    mockNavigate.mockReset();
  });

  it('shows validation error when submitted with empty credentials', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText('Please enter both email and password.')).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('logs in and navigates to /dashboard on valid submission', async () => {
    mockLogin.mockResolvedValueOnce({ user: { name: 'Tester' } });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText(/you@company\.com/i), 'tester@example.com');
    await userEvent.type(screen.getByPlaceholderText(/enter your password/i), 'Password123!');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(mockLogin).toHaveBeenCalledWith('tester@example.com', 'Password123!', false);
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
  });

  it('displays invalid credentials error on 401 response', async () => {
    mockLogin.mockRejectedValueOnce({
      response: { status: 401, data: { message: 'Invalid email or password' } }
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText(/you@company\.com/i), 'wrong@example.com');
    await userEvent.type(screen.getByPlaceholderText(/enter your password/i), 'WrongPass123');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(
      await screen.findByText(/Invalid email or password\. Please verify your credentials/i)
    ).toBeInTheDocument();
  });

  it('opens Forgot Password modal when Forgot password? is clicked', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /forgot password/i }));
    expect(screen.getByRole('heading', { name: /forgot password/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeInTheDocument();
  });
});
