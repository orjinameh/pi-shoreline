import { test, expect, type Page } from '@playwright/test';

type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }

interface ApiState {
  bottles: BottleRecord[];
}

async function stubApis(page: Page, state: ApiState): Promise<void> {
  // Requires: GET /api/session
  await page.route('**/api/session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, uid: 'u-sender', username: 'sender.pi' }),
    }),
  );
  // Requires: GET /api/bottles
  await page.route('**/api/bottles', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({ status: 200, json: { bottles: state.bottles } });
      return;
    }
    // Requires: POST /api/bottles
    if (method === 'POST') {
      const body = route.request().postDataJSON() as { note: string; recipientUid: string };
      const record: BottleRecord = {
        id: `bottle-${state.bottles.length + 1}`,
        senderUid: 'u-sender',
        senderUsername: 'sender.pi',
        recipientUid: body.recipientUid,
        note: body.note,
        status: 'sent',
        createdAt: new Date().toISOString(),
        openedAt: null,
        reply: null,
        replyBottleId: null,
        replyToId: null,
      };
      state.bottles.push(record);
      await route.fulfill({ status: 201, json: record });
      return;
    }
    await route.fallback();
  });
}

test('empty inbox exposes an explicit first-bottle CTA', async ({ page }) => {
  await stubApis(page, { bottles: [] });
  await page.goto('/shore');
  await expect(page.getByTestId('inbox-empty')).toBeVisible();
  await expect(page.getByTestId('first-bottle-cta')).toHaveText('Send your first bottle');
  await expect(page.getByTestId('first-bottle-cta')).toHaveAttribute('href', '/compose');
});

test('compose reaches a pending tile with a text state label', async ({ page }) => {
  await stubApis(page, { bottles: [] });
  await page.goto('/compose');
  await expect(page.getByTestId('uid-hint')).toBeVisible();
  await page.getByTestId('compose-note').fill('A quiet joke for the shore');
  await page.getByTestId('compose-recipient').fill('P12345678');
  await page.getByTestId('send-bottle').click();
  await expect(page.getByTestId('pending-tile')).toHaveAttribute('data-state', 'sent');
  await expect(page.getByTestId('state-label')).toContainText('Pending open');
  await page.getByTestId('back-to-shore').click();
  await expect(page.getByTestId('bottle-tile')).toHaveAttribute('data-state', 'sent');
  await expect(page.getByTestId('bottle-tile')).toContainText('Pending open');
  await expect(page.getByTestId('newest-label')).toContainText('Newest');
});
