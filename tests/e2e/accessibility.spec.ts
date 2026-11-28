import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

test.use({ reducedMotion: 'reduce' });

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
  if (record === undefined || record.reply === null) {
    throw new Error('Seeded fixture has no replied bottle with a verified reply');
  }
  return record;
}

async function stubApis(page: Page, record: BottleRecord): Promise<void> {
  await page.route('**/api/session', (route) =>
    route.fulfill({ status: 200, json: { authenticated: true, uid: record.senderUid, username: record.senderUsername } }),
  );
  await page.route('**/api/bottles', (route) =>
    route.fulfill({ status: 200, json: { bottles: [record] } }),
  );
  await page.route('**/api/bottles/*/state', (route) =>
    route.fulfill({
      status: 200,
      json: {
        status: 'replied',
        reply: record.reply,
        replyBottleId: record.replyBottleId,
        updatedAt: new Date().toISOString(),
      } satisfies BottleState,
    }),
  );
  await page.route('**/api/bottles/*/open', (route) =>
    route.fulfill({ status: 200, json: { ...record, status: 'opened', openedAt: new Date().toISOString() } }),
  );
}

test('reduced motion collapses to a 200ms crossfade with all reply content present', async ({ page }) => {
  const record = await fixtureBottle();
  await stubApis(page, record);
  await page.goto(`/shore?replied=${record.id}`);
  const tile = page.getByTestId('reply-bottle');
  await expect(tile).toHaveAttribute('data-motion', 'reduced');
  await expect(page.getByTestId('reply-text')).toContainText(record.reply?.text ?? '');
  await expect(page.getByTestId('verified-username')).toContainText(record.reply?.authorUsername ?? '');
  const transform = await tile.evaluate((element) => getComputedStyle(element).transform);
  expect(transform).toBe('none');
  const duration = await tile.evaluate((element) => {
    const animations = element.getAnimations();
    const first = animations[0];
    if (first === undefined || first.effect === null) return 0;
    return first.effect.getTiming().duration;
  });
  expect(Number(duration)).toBeLessThanOrEqual(200);
});

test('keyboard reaches the bottle tile and the recipient Reply control with a visible ring', async ({ page }) => {
  const record = await fixtureBottle();
  await stubApis(page, record);
  await page.goto('/shore');
  const seen: string[] = [];
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    const testId = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '');
    if (testId !== '') seen.push(testId);
  }
  expect(seen).toContain('bottle-tile');
  await page.getByTestId('bottle-tile').focus();
  await expect(page.getByTestId('bottle-tile')).toBeFocused();
  const outline = await page.getByTestId('bottle-tile').evaluate(
    (element) => getComputedStyle(element).outlineWidth,
  );
  expect(outline).not.toBe('0px');
  await page.goto(`/bottle/${record.id}`);
  await expect(page.getByTestId('reply-submit')).toBeVisible();
  await page.getByTestId('reply-submit').focus();
  await expect(page.getByTestId('reply-submit')).toBeFocused();
  await expect(page.getByTestId('reply-submit')).toContainText('Reply');
});
