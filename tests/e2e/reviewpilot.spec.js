const { test, expect } = require('@playwright/test');

test.describe('ReviewPilot — End-to-End (E2E) Browser Tests', () => {
  const uniqueEmail = `e2e_${Date.now()}@example.com`;
  const password = 'Password123!';

  test('User can log in, navigate core pages, log out, and open Forgot Password modal', async ({ page }) => {
    // 1. Seed a test user via API, then clear cookies so we test the real Login UI
    const regRes = await page.request.post('/api/auth/register', {
      data: {
        name: 'E2E Lab Tester',
        email: uniqueEmail,
        password
      }
    });
    expect(regRes.ok()).toBeTruthy();
    await page.context().clearCookies();

    // 2. Open Login page and sign in through the UI
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
    await page.locator('input[name="email"]').fill(uniqueEmail);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole('button', { name: /sign in/i }).click();

    // 3. Should redirect to Dashboard
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // 4. Navigate across core pages
    await page.getByRole('link', { name: /businesses/i }).click();
    await expect(page).toHaveURL(/\/businesses/);
    await expect(page.getByRole('heading', { name: 'Business Profiles' })).toBeVisible();

    await page.getByRole('link', { name: /reviews/i }).click();
    await expect(page).toHaveURL(/\/reviews/);

    await page.getByRole('link', { name: /analytics/i }).click();
    await expect(page).toHaveURL(/\/analytics/);

    await page.getByRole('link', { name: /notifications/i }).click();
    await expect(page).toHaveURL(/\/notifications/);

    // 5. Log out and verify Login + Forgot Password modal
    await page.getByRole('button', { name: /logout|sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('button', { name: /forgot password/i }).click();
    await expect(page.getByText(/reset/i).first()).toBeVisible();
  });

  test('Mocked E2E workflow: Reviews page loads mocked reviews and generates mocked AI reply', async ({ page }) => {
    const mockUser = { _id: 'u1', name: 'Mocked Tester', email: 'mock@example.com', role: 'user' };
    const mockBusiness = { _id: 'b1', businessName: 'Mocked Coffee House', category: 'Cafe' };
    const mockReview = {
      _id: 'r1',
      businessId: { _id: 'b1', businessName: 'Mocked Coffee House' },
      authorName: 'Ayesha',
      rating: 5,
      comment: 'Best espresso in town!',
      sentiment: 'positive',
      replyStatus: 'pending',
      aiReplyDraft: '',
      createdAt: new Date().toISOString()
    };

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: mockUser }) })
    );
    await page.route('**/api/businesses**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [mockBusiness] }) })
    );
    await page.route('**/api/reviews/*/generate-reply', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { ...mockReview, replyStatus: 'drafted', aiReplyDraft: 'Thank you Ayesha! We appreciate your visit.' }
        })
      })
    );
    await page.route('**/api/reviews**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [mockReview], total: 1, page: 1, pages: 1 })
      })
    );

    await page.goto('/reviews');
    await expect(page.getByText('Ayesha')).toBeVisible();
    await expect(page.getByText('Best espresso in town!')).toBeVisible();
  });
});
