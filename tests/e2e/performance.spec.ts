import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ANIMATED_PROPERTIES } from '../../lib/motion/constants';

// Requires: function ReplyBottle(props: ReplyBottleProps): JSX.Element (rendered by app/shore/page.tsx)
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }

function recordsOf(value: unknown): BottleRecord[] {
  if (Array.isArray(value)) return value as BottleRecord[];
  if (typeof value === 'object' && value !== null && 'bottles' in value) {
    const bottles = (value as { bottles: unknown }).bottles;
    if (Array.isArray(bottles)) return bottles as BottleRecord[];
  }
  return [];
}

function kebabCase(key: string): string {
  return key.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
}

async function offlineFixtures(page: Page, record: BottleRecord): Promise<void> {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
    if (local || url.protocol === 'data:') void route.continue();
    else void route.abort();
  });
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
      },
    }),
  );
}

test('motion uses only transform, opacity and stroke-dashoffset and completes offline', async ({ page }) => {
  const raw = await readFile(join(process.cwd(), 'tests/fixtures/bottles.json'), 'utf8');
  const records = recordsOf(JSON.parse(raw) as unknown);
  const record = records.find((item) => item.status === 'replied' && item.reply !== null);
  if (record === undefined || record.reply === null) {
    throw new Error('Seeded fixture has no replied bottle with a verified reply');
  }
  await offlineFixtures(page, record);
  await page.goto(`/shore?replied=${record.id}`);
  await page.waitForTimeout(500);

  const animatedProperties = await page.evaluate(() => {
    const properties: string[] = [];
    for (const animation of document.getAnimations()) {
      const effect = animation.effect as KeyframeEffect | null;
      if (effect === null) continue;
      for (const frame of effect.getKeyframes()) {
        for (const key of Object.keys(frame)) {
          if (key === 'offset' || key === 'computedOffset' || key === 'easing' || key === 'composite') continue;
          properties.push(key);
        }
      }
    }
    return properties;
  });
  expect(animatedProperties.length).toBeGreaterThan(0);
  for (const property of animatedProperties) {
    expect(ANIMATED_PROPERTIES).toContain(kebabCase(property));
  }
  expect(await page.locator('canvas').count()).toBe(0);
  await expect(page.getByTestId('reply-bottle')).toHaveAttribute('data-state', 'replied', { timeout: 1200 });
  await expect(page.getByTestId('reply-text')).toContainText(record.reply.text);
});
