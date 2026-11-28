import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Requires: tests/fixtures/bottles.json
// Requires: interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }

function recordsOf(value: unknown): BottleRecord[] {
  if (Array.isArray(value)) return value as BottleRecord[];
  if (typeof value === 'object' && value !== null && 'bottles' in value) {
    const bottles = (value as { bottles: unknown }).bottles;
    if (Array.isArray(bottles)) return bottles as BottleRecord[];
  }
  return [];
}

async function fixtureBottle(): Promise<BottleRecord> {
  const raw = await readFile(join(process.cwd(), 'tests/fixtures/bottles.json'), 'utf8');
  const records = recordsOf(JSON.parse(raw) as unknown);
  const record = records.find((item) => item.status === 'replied' && item.reply !== null);
  expect(record, 'fixture must seed a replied bottle').toBeDefined();
  if (record === undefined || record.reply === null) {
    throw new Error('Seeded fixture has no replied bottle with a verified reply');
  }
  return record;
}

async function stubApis(page: Page, record: BottleRecord, state: { value: BottleState }): Promise<void> {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      status: 200,
      json: { authenticated: true, uid: record.senderUid, username: record.senderUsername },
    }),
  );
  await page.route('**/api/bottles', (route) =>
    route.fulfill({ status: 200, json: { bottles: [record] } }),
  );
  // Requires: GET /api/bottles/:id/state
  await page.route('**/api/bottles/*/state', (route) =>
    route.fulfill({ status: 200, json: state.value }),
  );
}

test('real replied state starts the 1200ms ink return and ends in a verified record', async ({ page }) => {
  const record = await fixtureBottle();
  const state: { value: BottleState } = {
    value: { status: 'sent', reply: null, replyBottleId: null, updatedAt: new Date().toISOString() },
  };
  await stubApis(page, record, state);
  await page.goto(`/shore?replied=${record.id}`);

  await page.waitForTimeout(250);
  if (record.reply === null) throw new Error('Fixture reply is required');
  state.value = {
    status: 'replied',
    reply: record.reply,
    replyBottleId: record.replyBottleId,
    updatedAt: new Date().toISOString(),
  };
  const triggerAt = Date.now();

  await expect(page.getByTestId('reply-bottle')).toHaveAttribute('data-state', 'replied', { timeout: 1200 });
  expect(Date.now() - triggerAt).toBeLessThanOrEqual(1200);
  await expect(page.getByTestId('cork')).toBeVisible();
  await expect(page.getByTestId('wet-ink')).toBeVisible();
  await expect(page.getByTestId('verified-username')).toContainText(record.reply.authorUsername);
  await expect(page.getByTestId('reply-text')).toContainText(record.reply.text);
});
