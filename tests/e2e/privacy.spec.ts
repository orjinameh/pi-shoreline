import { expect, test } from '@playwright/test';

// Upstream contract consumed verbatim from shore-and-motion task 3.1:
// function GuestShore(): JSX.Element
// That component serves the guest shore at "/"; this spec starts there as an
// unauthenticated guest and follows the privacy route without a session.

test.describe('privacy compliance surface', () => {
  test('is reachable from the guest shore and discloses essential-only collection', async ({ page }) => {
    const shoreResponse = await page.goto('/');
    expect(shoreResponse?.ok()).toBe(true);
    await expect(page.locator('body')).toBeVisible();

    const privacyResponse = await page.goto('/privacy');
    expect(privacyResponse?.ok()).toBe(true);
    await expect(page).toHaveURL(/\/privacy$/);

    const main = page.locator('main');
    await expect(main).toContainText('Privacy Policy');
    await expect(main).toContainText('essential');
    await expect(main).toContainText('Pi uid');
    await expect(main).toContainText('username');
    await expect(main).toContainText('bottle notes');
    await expect(main).toContainText('replies');
    await expect(main).toContainText('session token');
    await expect(main).toContainText('no payment data');
    await expect(main).toContainText('no third-party login');
    await expect(main).toContainText('retention');
    await expect(main).toContainText('deletion');
    await expect(main).toContainText('PRIVACY_CONTACT_EMAIL');
    await expect(main).toContainText('sandbox');
  });

  test('serves a real bottle logo mark', async ({ request }) => {
    const response = await request.get('/logo.svg');
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
    const body = await response.text();
    expect(body.trimStart()).toContain('<svg');
    expect(body).toContain('<path');
  });
});
