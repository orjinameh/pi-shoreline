import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
// Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
import { loadConfig, type AppConfig } from '../../lib/config';
import { createMongoRepository, closeMongoRepository } from '../../lib/bottle/mongo-repository';
import { createMockRepository } from '../../lib/bottle/mock-repository';
import type { BottleRepository } from '../../lib/bottle/repository';
import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from '../../lib/bottle/types';
import fixtureData from '../fixtures/bottles.json';

const config: AppConfig = loadConfig({ NODE_ENV: 'test' });
const seed: BottleRecord[] = fixtureData as unknown as BottleRecord[];
const sender: NewBottleInput = {
  senderUid: 'pioneer-sender',
  senderUsername: 'verified-sender.pi',
  recipientUid: 'pioneer-recipient',
  note: 'Hello from the shore',
};
const reply: BottleReply = {
  text: 'It landed!',
  authorUid: 'pioneer-recipient',
  authorUsername: 'verified-recipient.pi',
  createdAt: '2026-11-28T12:00:00.000Z',
};

let mongo: MongoMemoryServer;
let repo: BottleRepository;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  repo = await createMongoRepository(mongo.getUri());
}, 120_000);

afterAll(async () => {
  if (repo !== undefined) await closeMongoRepository(repo);
  if (mongo !== undefined) await mongo.stop();
});

describe('Mongo BottleRepository', () => {
  it('inserts with a hex ObjectId and finds by id', async () => {
    const inserted = await repo.insert(sender);
    expect(inserted.id).toMatch(/^[0-9a-f]{24}$/);
    expect(inserted.status).toBe('sent');
    expect(inserted.openedAt).toBeNull();
    expect(inserted.reply).toBeNull();
    expect(inserted.replyBottleId).toBeNull();
    expect(inserted.replyToId).toBeNull();
    expect(await repo.findById(inserted.id)).toEqual(inserted);
    expect(await repo.findById('not-an-object-id')).toBeNull();
  });

  it('lists bottles where the uid is sender or recipient', async () => {
    const inserted = await repo.insert(sender);
    const asSender = await repo.listForUser('pioneer-sender');
    const asRecipient = await repo.listForUser('pioneer-recipient');
    expect(asSender.map((bottle) => bottle.id)).toContain(inserted.id);
    expect(asRecipient.map((bottle) => bottle.id)).toContain(inserted.id);
    expect(await repo.listForUser('unknown-pioneer')).toEqual([]);
  });

  it('marks opened, attaches a reply and exposes only minimal state', async () => {
    const inserted = await repo.insert(sender);
    const opened = await repo.markOpened(inserted.id, '2026-11-28T11:00:00.000Z');
    expect(opened?.status).toBe('opened');
    expect(opened?.openedAt).toBe('2026-11-28T11:00:00.000Z');
    const replied = await repo.attachReply(inserted.id, reply, 'reply-bottle-id');
    expect(replied?.status).toBe('replied');
    expect(replied?.reply).toEqual(reply);
    expect(replied?.replyBottleId).toBe('reply-bottle-id');
    const state: BottleState | null = await repo.findState(inserted.id);
    expect(Object.keys(state ?? {}).sort()).toEqual(['reply', 'replyBottleId', 'status', 'updatedAt']);
    expect(state?.status).toBe('replied');
    expect(state?.reply?.authorUsername).toBe('verified-recipient.pi');
    expect(await repo.findState('not-an-object-id')).toBeNull();
  });

  it('resolves mock mode from the shared config under test', () => {
    expect(config.piMode).toBe('mock');
  });
});

describe('mock BottleRepository', () => {
  it('mirrors the Mongo interface over a private copy of the fixtures', async () => {
    const mock: BottleRepository = createMockRepository(seed);
    const inserted = await mock.insert(sender);
    expect(inserted.id).toMatch(/^mock-bottle-\d+$/);
    expect(inserted.status).toBe('sent');
    expect((await mock.findById(inserted.id))?.note).toBe('Hello from the shore');
    expect((await mock.listForUser('pioneer-sender')).some((bottle) => bottle.id === inserted.id)).toBe(true);
    expect((await mock.markOpened(inserted.id, '2026-11-28T11:00:00.000Z'))?.status).toBe('opened');
    expect((await mock.attachReply(inserted.id, reply, 'reply-bottle-id'))?.status).toBe('replied');
    expect((await mock.findState(inserted.id))?.reply).toEqual(reply);
    expect(seed.some((bottle) => bottle.id === inserted.id)).toBe(false);
  });

  it('seeds all five UI states, including a replied bottle with a verified username', async () => {
    const mock: BottleRepository = createMockRepository(seed);
    const ids = seed.map((bottle) => bottle.id);
    expect(ids).toContain('bottle-guest-shore-1');
    expect(ids).toContain('bottle-sent-1');
    expect(ids).toContain('bottle-opened-1');
    expect(ids).toContain('bottle-replied-1');
    expect(ids).toContain('bottle-reply-bottle-1');
    const replied = await mock.findById('bottle-replied-1');
    expect(replied?.status).toBe('replied');
    expect(replied?.reply?.authorUid).toBe('pioneer-recipient');
    expect(replied?.reply?.authorUsername).toBe('verified-recipient.pi');
    expect(replied?.replyBottleId).toBe('bottle-reply-bottle-1');
  });
});
