// Requires (verbatim from spec §6, supplied by Tasks 2.1/2.2 and Task 1.4):
// function createBottle(input: NewBottleInput, now: () => string): BottleRecord
// function assertCanOpen(bottle: BottleRecord, uid: string): void
// function openBottle(bottle: BottleRecord, at: string): BottleRecord
// function buildInbox(bottles: BottleRecord[], uid: string): { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] }
// function getSession(request: Request): Promise<SessionRecord | null>
// interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }
// interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }
import { describe, expect, it } from 'vitest';
import { GET as getInbox, POST as postBottle } from '../../app/api/bottles/route';
import { GET as getBottle } from '../../app/api/bottles/[id]/route';
import { POST as postOpen } from '../../app/api/bottles/[id]/open/route';
import { setApiDependencies, type BottleRepository, type NotifyInput, type NotifyResult, type PiPlatform, type SessionStore } from '../../lib/auth/session';
import { createBottle, openBottle, type BottleRecord } from '../../lib/bottle/domain';

const SENDER = 'P11111111';
const RECIPIENT = 'P22222222';
const OUTSIDER = 'P33333333';
const AT = '2026-11-28T12:00:00.000Z';

function fixture(overrides: Partial<BottleRecord> = {}): BottleRecord {
  return {
    id: 'b-1',
    senderUid: SENDER,
    senderUsername: 'alice',
    recipientUid: RECIPIENT,
    note: 'hello shore',
    status: 'sent',
    createdAt: AT,
    openedAt: null,
    reply: null,
    replyBottleId: null,
    replyToId: null,
    ...overrides,
  };
}

function setup(seed: BottleRecord[] = [], notifyMode: 'ok' | 'throw' = 'ok') {
  const bottles = new Map<string, BottleRecord>(seed.map((bottle) => [bottle.id, bottle]));
  const notifyCalls: NotifyInput[] = [];
  let current = { uid: SENDER, username: 'alice' };

  const bottleRepository: BottleRepository = {
    async insert(input) {
      const record = createBottle(input, () => AT);
      bottles.set(record.id, record);
      return record;
    },
    async findById(id) {
      return bottles.get(id) ?? null;
    },
    async listForUser(uid) {
      return [...bottles.values()].filter((bottle) => bottle.senderUid === uid || bottle.recipientUid === uid);
    },
    async markOpened(id, at) {
      const bottle = bottles.get(id);
      if (bottle === undefined) {
        return null;
      }
      const opened = openBottle(bottle, at);
      bottles.set(id, opened);
      return opened;
    },
    async attachReply() {
      return null;
    },
    async findState() {
      return null;
    },
  };

  const piPlatform: PiPlatform = {
    async verifyAccessToken() {
      return current;
    },
    async notify(input: NotifyInput): Promise<NotifyResult> {
      notifyCalls.push(input);
      if (notifyMode === 'throw') {
        throw new Error('Pi notify returned 503');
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
    bottles,
    notifyCalls,
    setUser(uid: string, username: string) {
      current = { uid, username };
    },
  };
}

function authed(url: string, method = 'GET', body?: unknown): Request {
  const headers: Record<string, string> = { cookie: 'pi_session=valid' };
  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return new Request(url, init);
}

function params(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe('bottle routes', () => {
  it('requires a Pi session on every route', async () => {
    setup();
    const guestPost = await postBottle(new Request('http://localhost/api/bottles', { method: 'POST' }));
    expect(guestPost.status).toBe(401);
    expect(await guestPost.json()).toEqual({ error: 'Sign in with Pi to send a bottle', code: 'unauthenticated' });

    expect((await getInbox(new Request('http://localhost/api/bottles'))).status).toBe(401);
    expect((await getBottle(new Request('http://localhost/api/bottles/b-1'), params('b-1'))).status).toBe(401);
    expect((await postOpen(new Request('http://localhost/api/bottles/b-1/open', { method: 'POST' }), params('b-1'))).status).toBe(401);
  });

  it('POST /api/bottles validates note and recipientUid', async () => {
    const { bottles } = setup();
    const longNote = await postBottle(authed('http://localhost/api/bottles', 'POST', { note: 'x'.repeat(501), recipientUid: RECIPIENT }));
    expect(longNote.status).toBe(400);
    expect((await longNote.json()).code).toBe('invalid_input');

    const badUid = await postBottle(authed('http://localhost/api/bottles', 'POST', { note: 'hello', recipientUid: 'not-a-pi-uid' }));
    expect(badUid.status).toBe(400);
    expect((await badUid.json()).code).toBe('invalid_input');
    expect(bottles.size).toBe(0);
  });

  it('POST /api/bottles persists the session identity and notifies the recipient', async () => {
    const { bottles, notifyCalls } = setup();
    const response = await postBottle(
      authed('http://localhost/api/bottles', 'POST', { note: 'hello shore', recipientUid: RECIPIENT }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { bottle: BottleRecord; notify: { delivered: boolean; error?: string } };
    expect(body.bottle).toMatchObject({
      senderUid: SENDER,
      senderUsername: 'alice',
      recipientUid: RECIPIENT,
      note: 'hello shore',
      status: 'sent',
    });
    expect(body.notify).toEqual({ delivered: true });
    expect(bottles.get(body.bottle.id)).toEqual(body.bottle);
    expect(notifyCalls).toEqual([
      {
        userUid: RECIPIENT,
        title: 'A bottle washed ashore',
        body: 'alice sent you a note',
        subroute: `/bottle/${body.bottle.id}`,
      },
    ]);
  });

  it('POST /api/bottles still returns 200 with a retryable notify state when notification fails', async () => {
    const { bottles } = setup([], 'throw');
    const response = await postBottle(
      authed('http://localhost/api/bottles', 'POST', { note: 'hello shore', recipientUid: RECIPIENT }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { bottle: BottleRecord; notify: { delivered: boolean; error?: string } };
    expect(body.notify.delivered).toBe(false);
    expect(body.notify.error).toBe('Pi notify returned 503');
    expect(bottles.size).toBe(1);
  });

  it('GET /api/bottles returns the partitioned inbox', async () => {
    const seeds = [
      fixture({ id: 'sent-1', createdAt: '2026-11-28T12:00:00.000Z' }),
      fixture({ id: 'received-1', senderUid: OUTSIDER, senderUsername: 'carol', recipientUid: SENDER, createdAt: '2026-11-28T13:00:00.000Z' }),
      fixture({ id: 'replied-1', status: 'replied', replyBottleId: 'reply-1', createdAt: '2026-11-28T11:00:00.000Z' }),
    ];
    setup(seeds);
    const response = await getInbox(authed('http://localhost/api/bottles'));

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      sent: BottleRecord[];
      received: BottleRecord[];
      replied: BottleRecord[];
      bottles: BottleRecord[];
    };
    expect(body.sent.map((bottle) => bottle.id)).toEqual(['sent-1']);
    expect(body.received.map((bottle) => bottle.id)).toEqual(['received-1']);
    expect(body.replied.map((bottle) => bottle.id)).toEqual(['replied-1']);
    expect(body.bottles.map((bottle) => bottle.id)).toEqual(['received-1', 'sent-1', 'replied-1']);
    expect(body.bottles).toHaveLength(3);
    expect(new Set(body.bottles.map((bottle) => bottle.id))).toEqual(new Set(['sent-1', 'received-1', 'replied-1']));
  });

  it('GET /api/bottles/:id returns 404, 403 for non-recipients and 200 for the recipient', async () => {
    setup([fixture()]);
    const missing = await getBottle(authed('http://localhost/api/bottles/nope'), params('nope'));
    expect(missing.status).toBe(404);
    expect((await missing.json()).code).toBe('not_found');

    const senderView = await getBottle(authed('http://localhost/api/bottles/b-1'), params('b-1'));
    expect(senderView.status).toBe(403);
    expect((await senderView.json()).code).toBe('forbidden');

    const { setUser } = setup([fixture()]);
    setUser(RECIPIENT, 'bob');
    const recipientView = await getBottle(authed('http://localhost/api/bottles/b-1'), params('b-1'));
    expect(recipientView.status).toBe(200);
    expect(((await recipientView.json()) as { bottle: BottleRecord }).bottle.id).toBe('b-1');
  });

  it('POST /api/bottles/:id/open marks the bottle opened only for its recipient', async () => {
    const { bottles, setUser } = setup([fixture()]);
    setUser(RECIPIENT, 'bob');
    const response = await postOpen(authed('http://localhost/api/bottles/b-1/open', 'POST'), params('b-1'));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { bottle: BottleRecord };
    expect(body.bottle.status).toBe('opened');
    expect(body.bottle.openedAt).not.toBeNull();
    expect(bottles.get('b-1')?.status).toBe('opened');

    setUser(OUTSIDER, 'carol');
    const forbidden = await postOpen(authed('http://localhost/api/bottles/b-1/open', 'POST'), params('b-1'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe('forbidden');

    const missing = await postOpen(authed('http://localhost/api/bottles/nope/open', 'POST'), params('nope'));
    expect(missing.status).toBe(404);
  });
});
