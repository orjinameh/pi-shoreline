import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
// Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
import { loadConfig, type AppConfig } from '../../lib/config';
import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from '../../lib/pi/platform';
import { createRealPiPlatform } from '../../lib/pi/real';
import { createMockPiPlatform, mockTokenFor } from '../../lib/pi/mock';
import type { SessionRecord, SessionStore } from '../../lib/session/types';
import { createMongoSessionStore, closeMongoSessionStore } from '../../lib/session/mongo-store';
import { createMockSessionStore } from '../../lib/session/mock-store';

const config: AppConfig = loadConfig({
  PI_MODE: 'sandbox',
  PI_API_KEY: 'sandbox-only-key',
  NODE_ENV: 'test',
});

function stubFetch(
  implementation: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
) {
  const fetchMock = vi.fn(implementation);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const notifyInput: NotifyInput = {
  userUid: 'pioneer-recipient',
  title: 'A bottle landed',
  body: 'Open your shoreline',
  subroute: '/bottle/bottle-sent-1',
};

let mongo: MongoMemoryServer;
let mongoStore: SessionStore;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  mongoStore = await createMongoSessionStore(mongo.getUri());
}, 120_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  if (mongoStore !== undefined) await closeMongoSessionStore(mongoStore);
  if (mongo !== undefined) await mongo.stop();
});

describe('real PiPlatform', () => {
  it('verifies an access token with GET /v2/me and a Bearer header', async () => {
    const fetchMock = stubFetch(async () =>
      new Response(JSON.stringify({ uid: 'pioneer-sender', username: 'verified-sender.pi' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const platform: PiPlatform = createRealPiPlatform(config);
    const identity: PiIdentity = await platform.verifyAccessToken('token-from-pi');
    expect(identity).toEqual({ uid: 'pioneer-sender', username: 'verified-sender.pi' });
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('fetch was not called');
    expect(String(call[0])).toBe('https://api.minepi.com/v2/me');
    expect(call[1]?.method).toBe('GET');
    const headers = (call[1]?.headers ?? {}) as unknown as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token-from-pi');
  });

  it('throws on a non-2xx response or missing identity fields', async () => {
    const platform: PiPlatform = createRealPiPlatform(config);
    stubFetch(async () => new Response('{}', { status: 401 }));
    await expect(platform.verifyAccessToken('bad')).rejects.toThrow('status 401');
    stubFetch(async () => new Response(JSON.stringify({ uid: 'only-uid' }), { status: 200 }));
    await expect(platform.verifyAccessToken('bad')).rejects.toThrow('missing uid or username');
  });

  it('posts the notification payload with a Key header', async () => {
    const fetchMock = stubFetch(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const platform: PiPlatform = createRealPiPlatform(config);
    const result: NotifyResult = await platform.notify(notifyInput);
    expect(result).toEqual({ delivered: true });
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('fetch was not called');
    expect(String(call[0])).toBe('https://api.minepi.com/v2/in_app_notifications/notify');
    expect(call[1]?.method).toBe('POST');
    const headers = (call[1]?.headers ?? {}) as unknown as Record<string, string>;
    expect(headers.Authorization).toBe('Key sandbox-only-key');
    const body = JSON.parse(String(call[1]?.body)) as unknown as {
      notifications: Array<{ title: string; body: string; user_uid: string; subroute: string }>;
    };
    expect(body).toEqual({
      notifications: [
        {
          title: 'A bottle landed',
          body: 'Open your shoreline',
          user_uid: 'pioneer-recipient',
          subroute: '/bottle/bottle-sent-1',
        },
      ],
    });
  });

  it('returns a delivery failure value instead of throwing', async () => {
    const platform: PiPlatform = createRealPiPlatform(config);
    stubFetch(async () => new Response('unavailable', { status: 503 }));
    const rejected: NotifyResult = await platform.notify(notifyInput);
    expect(rejected.delivered).toBe(false);
    expect(rejected.error).toContain('503');
    stubFetch(async () => {
      throw new Error('offline');
    });
    expect(await platform.notify(notifyInput)).toEqual({ delivered: false, error: 'offline' });
    expect(await platform.notify({ ...notifyInput, subroute: 'bottle/1' })).toEqual({
      delivered: false,
      error: 'subroute must start with /',
    });
  });
});

describe('mock PiPlatform', () => {
  it('uses deterministic fixture identities and never calls the network', async () => {
    const fetchMock = stubFetch(async () => {
      throw new Error('network is forbidden in mock mode');
    });
    const platform: PiPlatform = createMockPiPlatform();
    expect(await platform.verifyAccessToken(mockTokenFor('pioneer-sender'))).toEqual({
      uid: 'pioneer-sender',
      username: 'verified-sender.pi',
    });
    expect(await platform.verifyAccessToken(mockTokenFor('pioneer-recipient'))).toEqual({
      uid: 'pioneer-recipient',
      username: 'verified-recipient.pi',
    });
    expect(await platform.notify(notifyInput)).toEqual({ delivered: true });
    expect(fetchMock.mock.calls).toHaveLength(0);
  });
});

describe('session stores', () => {
  const identity: PiIdentity = { uid: 'pioneer-sender', username: 'verified-sender.pi' };

  it('creates and reads a 32-byte-hex, seven-day token in the mock store', async () => {
    const store: SessionStore = createMockSessionStore();
    const created: SessionRecord = await store.create(identity);
    expect(created.token).toMatch(/^[0-9a-f]{64}$/);
    expect(Date.parse(created.expiresAt) - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
    expect(Date.parse(created.expiresAt) - Date.now()).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
    expect(await store.get(created.token)).toEqual(created);
    expect(await store.get('missing-token')).toBeNull();
  });

  it('creates and reads a 32-byte-hex, seven-day token in MongoDB', async () => {
    const first: SessionRecord = await mongoStore.create(identity);
    const second: SessionRecord = await mongoStore.create(identity);
    expect(first.token).toMatch(/^[0-9a-f]{64}$/);
    expect(second.token).not.toBe(first.token);
    expect(Date.parse(first.expiresAt) - Date.now()).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
    expect(await mongoStore.get(first.token)).toEqual(first);
    expect(await mongoStore.get('missing-token')).toBeNull();
  });
});
