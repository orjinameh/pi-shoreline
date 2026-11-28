import { test, expect, type Page } from '@playwright/test';

const PRIVATE_STRINGS = ['PRIVATE-NOTE-3.1', 'private-uid-3.1', 'private.username.3.1'];

async function stubApis(page: Page): Promise<void> {
  // Requires: GET /api/session
  await page.route('**/api/session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: false, publicBottleCount: 12 }),
    }),
  );
  await page.route('**/api/auth/verify', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, uid: 'u-sender', username: 'sender.pi' }),
    }),
  );
  await page.addInitScript(() => {
    const host = window as unknown as {
      Pi: {
        authenticate: (scopes: string[], callback: (auth: unknown, error: unknown) => void) => void;
        openShareDialog: (title: string, message: string) => void;
      };
    };
    host.Pi = {
      authenticate: (scopes, callback) => {
        void scopes;
        callback({ accessToken: 'mock-token-3.1' }, null);
      },
      openShareDialog: () => undefined,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await stubApis(page);
});

test('guest shore renders only public scene and count before auth', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('guest-shore')).toBeVisible();
  await expect(page.getByTestId('public-bottle-count')).toContainText('12');
  await expect(page.getByTestId('sign-in-button')).toBeVisible();
  const body = (await page.locator('body').innerText()).toLowerCase();
  for (const secret of PRIVATE_STRINGS) {
    expect(body).not.toContain(secret.toLowerCase());
  }
  expect(await page.locator('[data-testid="note-text"]').count()).toBe(0);
  expect(await page.locator('[data-testid="uid"]').count()).toBe(0);
  expect(await page.locator('[data-testid="username"]').count()).toBe(0);
});

test('shore drawing finishes its paths and reduced motion skips the choreography', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-testid="guest-shore"]')).toHaveClass(/shore-motion-ready/);

  const dashArray = (selector: string): Promise<string> =>
    page.locator(selector).evaluate((element) => getComputedStyle(element).strokeDasharray);
  for (const selector of ['.journey-out', '.journey-back', '.shore-ink']) {
    await expect.poll(() => dashArray(selector), { timeout: 6000 }).toMatch(/^[\d.]+px, 0px$/);
  }
  await expect(page.locator('.shore-scene')).toHaveCSS('opacity', '1');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('[data-testid="guest-shore"]')).not.toHaveClass(/shore-motion-ready/);
  await expect(page.locator('.shore-ink')).toHaveCSS('stroke-dasharray', 'none');
});

test('keyboard Pi sign-in verifies the access token and locks to /shore', async ({ page }) => {
  const verified = page.waitForRequest(
    (request) => request.url().includes('/api/auth/verify') && request.method() === 'POST',
  );
  await page.goto('/');
  await page.getByTestId('sign-in-button').focus();
  await expect(page.getByTestId('sign-in-button')).toBeFocused();
  await page.keyboard.press('Enter');
  const request = await verified;
  const body = request.postDataJSON() as { accessToken?: string };
  expect(body.accessToken).toBe('mock-token-3.1');
  await expect(page).toHaveURL(/\/shore$/);
});
