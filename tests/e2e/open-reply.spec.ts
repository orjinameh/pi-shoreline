import { test, expect, type Page } from '@playwright/test';

type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface RecipientRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  note: string;
  status: BottleStatus;
  reply: BottleReply | null;
  replyBottleId: string | null;
  recipientUid: string;
  createdAt: string;
  openedAt: string | null;
}

const original: RecipientRecord = {
  id: 'bottle-1',
  senderUid: 'u-sender',
  senderUsername: 'sender.pi',
  recipientUid: 'u-recipient',
  note: 'PRIVATE-NOTE-3.3',
  status: 'sent',
  createdAt: new Date().toISOString(),
  openedAt: null,
  reply: null,
  replyBottleId: null,
};

async function stubApis(page: Page): Promise<void> {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      status: 200,
      json: { authenticated: true, uid: 'u-recipient', username: 'recipient.pi' },
    }),
  );
  // Requires: POST /api/bottles/:id/open
  await page.route('**/api/bottles/*/open', (route) =>
    route.fulfill({ status: 200, json: { ...original, status: 'opened', openedAt: new Date().toISOString() } }),
  );
  // Requires: POST /api/bottles/:id/reply
  await page.route('**/api/bottles/*/reply', (route) => {
    const body = route.request().postDataJSON() as { text: string };
    const replied: RecipientRecord = {
      ...original,
      status: 'replied',
      reply: {
        text: body.text,
        authorUid: 'u-recipient',
        authorUsername: 'recipient.pi',
        createdAt: new Date().toISOString(),
      },
      replyBottleId: 'bottle-2',
    };
    const replyBottle: RecipientRecord = {
      ...original,
      id: 'bottle-2',
      senderUid: 'u-recipient',
      senderUsername: 'recipient.pi',
      recipientUid: 'u-sender',
      note: body.text,
      status: 'sent',
      openedAt: null,
      reply: null,
      replyBottleId: null,
    };
    return route.fulfill({ status: 200, json: { original: replied, replyBottle, notify: { delivered: true } } });
  });
  await page.route('**/api/bottles', (route) =>
    route.fulfill({
      status: 200,
      json: {
        bottles: [
          {
            ...original,
            status: 'replied',
            reply: {
              text: 'It landed.',
              authorUid: 'u-recipient',
              authorUsername: 'recipient.pi',
              createdAt: new Date().toISOString(),
            },
            replyBottleId: 'bottle-2',
          },
        ],
      },
    }),
  );
}

test('deep link opens, replies, and the new bottle becomes visible', async ({ page }) => {
  await stubApis(page);
  await page.goto('/bottle/bottle-1');
  await expect(page.getByTestId('cork')).toBeVisible();
  await expect(page.getByTestId('original-note')).toContainText(original.note);
  await page.getByTestId('reply-input').fill('It landed.');
  await page.getByTestId('reply-submit').click();
  await expect(page.getByTestId('two-sided-record')).toBeVisible();
  await expect(page.getByTestId('reply-text')).toContainText('It landed.');
  await expect(page.getByTestId('new-bottle-link')).toHaveAttribute('href', '/bottle/bottle-2');
  await page.getByTestId('return-to-shore').click();
  await expect(page.getByTestId('bottle-tile')).toHaveAttribute('data-state', 'replied');
});

test('forbidden open renders a retryable inline control', async ({ page }) => {
  await stubApis(page);
  await page.unroute('**/api/bottles/*/open');
  const retries: string[] = [];
  await page.route('**/api/bottles/*/open', (route) => {
    retries.push(route.request().url());
    return route.fulfill({ status: 403, json: { error: 'Not your bottle', code: 'forbidden' } });
  });
  await page.goto('/bottle/bottle-1');
  await expect(page.getByTestId('recipient-error')).toHaveAttribute('data-code', 'forbidden');
  await expect(page.getByTestId('notify-retry')).toBeVisible();
  await page.getByTestId('notify-retry').click();
  expect(retries.length).toBeGreaterThanOrEqual(2);
});
