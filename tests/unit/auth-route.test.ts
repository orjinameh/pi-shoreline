// Requires (verbatim from spec §6, supplied by Task 1.4 and test:unit):
// interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }
// interface SessionStore { create(identity: PiIdentity): Promise<SessionRecord>; get(token: string): Promise<SessionRecord | null>; }
// test:unit
import { describe, expect, it } from 'vitest';
import { POST as verifyPost } from '../../app/api/auth/verify/route';
import { GET as sessionGet } from '../../app/api/session/route';
import {
  getSession,
  setApiDependencies,
  type ApiDependencies,
  type BottleRecord,
  type BottleRepository,
  type BottleState,
  type NotifyInput,
  type NotifyResult,
  type PiIdentity,
  type PiPlatform,
  type SessionRecord,
  type SessionStore,
} from '../../lib/auth/session';

function makeRepository(): BottleRepository {
  return {
    async insert(): Promise<BottleRecord> {
      throw new Error('repository is not used by auth routes');
    },
    async findById(): Promise<BottleRecord | null> {
      return null;
    },
    async listForUser(): Promise<BottleRecord[]> {
      return [];
    },
    async markOpened(): Promise<BottleRecord | null> {
      return null;
    },
    async attachReply(): Promise<BottleRecord | null> {
      return null;
    },
    async findState(): Promise<BottleState | null> {
      return null;
    },
  };
}

function setup() {
  const sessions = new Map<string, SessionRecord>();
  let createCalls = 0;

  const sessionStore: SessionStore = {
    async create(identity: PiIdentity): Promise<SessionRecord> {
      createCalls += 1;
      const record: SessionRecord = {
        token: `token-${createCalls}`,
        uid: identity.uid,
        username: identity.username,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
      sessions.set(record.token, record);
      return record;
    },
    async get(token: string): Promise<SessionRecord | null> {
      return sessions.get(token) ?? null;
    },
  };

  const piPlatform: PiPlatform = {
    async verifyAccessToken(accessToken: string): Promise<PiIdentity> {
      if (accessToken === 'upstream-error') {
        throw new Error('Pi /v2/me returned 500');
      }
      return { uid: 'P12345678', username: 'alice' };
    },
    async notify(_input: NotifyInput): Promise<NotifyResult> {
      return { delivered: true };
    },
  };

  const deps: ApiDependencies = { piPlatform, sessionStore, bottleRepository: makeRepository() };
  setApiDependencies(deps);
  return { deps, sessions, createCalls: () => createCalls };
}

function verifyRequest(body: unknown): Request {
  return new Request('http://localhost/api/auth/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('auth routes', () => {
  it('POST /api/auth/verify creates a session and sets an httpOnly lax cookie', async () => {
    const { sessions } = setup();
    const response = await verifyPost(verifyRequest({ accessToken: 'good-token' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ uid: 'P12345678', username: 'alice' });
    expect(sessions.size).toBe(1);

    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('pi_session=token-1');
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=604800');
    expect(cookie).not.toContain('Secure');
  });

  it('POST /api/auth/verify sets Secure when NODE_ENV is production', async () => {
    setup();
    const original = process.env.NODE_ENV;
    // Next.js types NODE_ENV as readonly; mutate through a typed view to keep the same runtime behavior.
    const mutableEnv = process.env as unknown as Record<string, string | undefined>;
    mutableEnv.NODE_ENV = 'production';
    try {
      const response = await verifyPost(verifyRequest({ accessToken: 'good-token' }));
      expect(response.status).toBe(200);
      expect(response.headers.get('set-cookie') ?? '').toContain('Secure');
    } finally {
      mutableEnv.NODE_ENV = original;
    }
  });

  it('POST /api/auth/verify rejects an invalid body without creating a session', async () => {
    const { createCalls } = setup();
    const response = await verifyPost(verifyRequest({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'accessToken must be a non-empty string', code: 'invalid_input' });
    expect(createCalls()).toBe(0);
  });

  it('POST /api/auth/verify returns upstream_unavailable and creates no session when /v2/me fails', async () => {
    const { sessions, createCalls } = setup();
    const response = await verifyPost(verifyRequest({ accessToken: 'upstream-error' }));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Pi identity service unavailable', code: 'upstream_unavailable' });
    expect(createCalls()).toBe(0);
    expect(sessions.size).toBe(0);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('GET /api/session returns the verified user for a live cookie and {user:null} without one', async () => {
    const { deps } = setup();
    const session = await deps.sessionStore.create({ uid: 'P12345678', username: 'alice' });

    const authed = await sessionGet(
      new Request('http://localhost/api/session', { headers: { cookie: `pi_session=${session.token}` } }),
    );
    expect(authed.status).toBe(200);
    expect(await authed.json()).toEqual({
      authenticated: true,
      uid: 'P12345678',
      username: 'alice',
      publicBottleCount: 0,
      user: { uid: 'P12345678', username: 'alice' },
    });

    const guest = await sessionGet(new Request('http://localhost/api/session'));
    expect(guest.status).toBe(200);
    expect(await guest.json()).toEqual({ authenticated: false, publicBottleCount: 0, user: null });
  });

  it('getSession returns null for unknown and expired tokens', async () => {
    const { deps, sessions } = setup();
    const unknown = new Request('http://localhost/api/session', { headers: { cookie: 'pi_session=missing' } });
    expect(await getSession(unknown)).toBeNull();

    const expired: SessionRecord = {
      token: 'expired',
      uid: 'P12345678',
      username: 'alice',
      expiresAt: '2020-01-01T00:00:00.000Z',
    };
    sessions.set(expired.token, expired);
    const stale = new Request('http://localhost/api/session', { headers: { cookie: 'pi_session=expired' } });
    expect(await getSession(stale)).toBeNull();

    const live = await deps.sessionStore.create({ uid: 'P12345678', username: 'alice' });
    const valid = new Request('http://localhost/api/session', { headers: { cookie: `pi_session=${live.token}` } });
    expect(await getSession(valid)).toMatchObject({ uid: 'P12345678', username: 'alice' });
  });
});
