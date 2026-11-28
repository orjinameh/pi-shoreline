// Requires (verbatim from spec §6, supplied by Tasks 2.2/2.4 and Task 1.4):
// function getSession(request: Request): Promise<SessionRecord | null>
// interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }
// interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }
import { describe, expect, it } from 'vitest';
import { GET as getState } from '../../app/api/bottles/[id]/state/route';
import { POST as postNotifyRetry } from '../../app/api/bottles/[id]/notify-retry/route';
import { getApiDependencies, setApiDependencies, type BottleRepository, type BottleState, type NotifyInput, type NotifyResult, type PiPlatform, type SessionStore } from '../../lib/auth/session';
import type { BottleRecord } from '../../lib/bottle/domain';

const SENDER = 'P11111111';
const RECIPIENT = 'P22222222';
const OUTSIDER = 'P33333333';
const AT = '2026-11-28T12:00:00.000Z';

const reply = {
  text: 'got it!',
  authorUid: RECIPIENT,
  authorUsername: 'bob',
  createdAt: '2026-11-28T12:10:00.000Z',
};

const bottle: BottleRecord = {
  id: 'b-1',
  senderUid: SENDER,
  senderUsername: 'alice',
  recipientUid: RECIPIENT,
  note: 'hello shore',
  status: 'replied',
  createdAt: AT,
  openedAt: AT,
  reply,
  replyBottleId: 'reply-1',
  replyToId: null,
};

const state: BottleState = {
  status: 'replied',
  reply,
  replyBottleId: 'reply-1',
  updatedAt: '2026-11-28T12:10:00.000Z',
};

function setup(options: { notifyMode?: 'ok' | 'throw'; missingState?: boolean; withReply?: boolean } = {}) {
  const notifyCalls: NotifyInput[] = [];
  let current = { uid: SENDER, username: 'alice' };
  const stored: BottleRecord = options.withReply === false ? { ...bottle, reply: null } : bottle;

  const bottleRepository: BottleRepository = {
    async insert() {
      throw new Error('repository insert is not used by state routes');
    },
    async findById(id) {
      return id === stored.id ? stored : null;
    },
    async listForUser() {
      return [stored];
    },
    async markOpened() {
      return null;
    },
    async attachReply() {
      return null;
    },
    async findState(id) {
      return options.missingState === true || id !== stored.id ? null : state;
    },
  };

  const piPlatform: PiPlatform = {
    async verifyAccessToken() {
      return current;
    },
    async notify(input: NotifyInput): Promise<NotifyResult> {
      notifyCalls.push(input);
      if (options.notifyMode === 'throw') {
        throw new Error('Notification center is unavailable');
      }
      return { delivered: true };
    },
  };

  const sessionStore: SessionStore = {
    async create(identity) {
      return { token: 'session', uid: identity.uid, username: identity.username, expiresAt: '2999-01-01T00:00:00.000Z' };
    },
    async get(token) {
      if (token !== 'valid') {
        return null;
      }
      return { token, uid: current.uid, username: current.username, expiresAt: '2999-01-01T00:00:00.000Z' };
    },
  };

  setApiDependencies({ piPlatform, sessionStore, bottleRepository });
  return {
    notifyCalls,
    setUser(uid: string, username: string) {
      current = { uid, username };
    },
  };
}

function authed(url: string, method = 'GET', authenticated = true): Request {
  const headers: Record<string, string> = {};
  if (authenticated) {
    headers.cookie = 'pi_session=valid';
  }
  return new Request(url, { method, headers });
}

function params(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe('state and notification retry routes', () => {
  it('requires a Pi session on both routes', async () => {
    setup();
    const stateResponse = await getState(authed('http://localhost/api/bottles/b-1/state', 'GET', false), params('b-1'));
    expect(stateResponse.status).toBe(401);
    expect((await stateResponse.json()).code).toBe('unauthenticated');

    const retryResponse = await postNotifyRetry(authed('http://localhost/api/bottles/b-1/notify-retry', 'POST', false), params('b-1'));
    expect(retryResponse.status).toBe(401);
    expect((await retryResponse.json()).code).toBe('unauthenticated');
  });

  it('GET /api/bottles/:id/state returns only the persisted state projection', async () => {
    setup();
    const response = await getState(authed('http://localhost/api/bottles/b-1/state'), params('b-1'));

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['reply', 'replyBottleId', 'status', 'updatedAt']);
    expect(body).toEqual(state);
  });

  it('GET state rejects outsiders, missing bottles and missing state', async () => {
    const { setUser } = setup();
    setUser(OUTSIDER, 'carol');
    const forbidden = await getState(authed('http://localhost/api/bottles/b-1/state'), params('b-1'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe('forbidden');

    const missing = await getState(authed('http://localhost/api/bottles/nope/state'), params('nope'));
    expect(missing.status).toBe(404);

    setup({ missingState: true });
    const noState = await getState(authed('http://localhost/api/bottles/b-1/state'), params('b-1'));
    expect(noState.status).toBe(404);
    expect((await noState.json()).code).toBe('not_found');
  });

  it('POST notify-retry re-sends the reply notification to the original sender', async () => {
    const { notifyCalls } = setup();
    const response = await postNotifyRetry(authed('http://localhost/api/bottles/b-1/notify-retry', 'POST'), params('b-1'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ delivered: true });
    expect(notifyCalls).toEqual([
      {
        userUid: SENDER,
        title: 'Your bottle came back',
        body: 'bob replied to your bottle',
        subroute: '/shore?replied=b-1',
      },
    ]);
  });

  it('POST notify-retry reports delivery failure without fabricating success', async () => {
    const { notifyCalls } = setup({ notifyMode: 'throw' });
    const response = await postNotifyRetry(authed('http://localhost/api/bottles/b-1/notify-retry', 'POST'), params('b-1'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ delivered: false, error: 'Notification center is unavailable' });
    expect(notifyCalls).toHaveLength(1);
  });

  it('POST notify-retry rejects outsiders and bottles with no reply', async () => {
    const { setUser } = setup();
    setUser(OUTSIDER, 'carol');
    const forbidden = await postNotifyRetry(authed('http://localhost/api/bottles/b-1/notify-retry', 'POST'), params('b-1'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe('forbidden');

    setup({ withReply: false });
    const noReply = await postNotifyRetry(authed('http://localhost/api/bottles/b-1/notify-retry', 'POST'), params('b-1'));
    expect(noReply.status).toBe(409);
    expect((await noReply.json()).code).toBe('conflict');
  });

  it('register wires mock dependencies at boot without touching MongoDB', async () => {
    const previousMode = process.env.PI_MODE;
    process.env.PI_MODE = 'mock';
    try {
      const { register } = await import('../../instrumentation');
      await register();
      expect(getApiDependencies().piPlatform).toBeDefined();
      expect(getApiDependencies().sessionStore).toBeDefined();
      expect(getApiDependencies().bottleRepository).toBeDefined();
    } finally {
      if (previousMode === undefined) delete process.env.PI_MODE;
      else process.env.PI_MODE = previousMode;
    }
  });
});
