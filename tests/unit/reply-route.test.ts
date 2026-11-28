// Requires (verbatim from spec §6, supplied by Tasks 2.1/2.2 and Task 1.4):
// function assertCanReply(bottle: BottleRecord, uid: string): void
// function replyToBottle(bottle: BottleRecord, input: { text: string; authorUid: string; authorUsername: string; at: string; replyBottleId: string }): { original: BottleRecord; replyBottle: BottleRecord }
// function getSession(request: Request): Promise<SessionRecord | null>
// interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }
// interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }
import { describe, expect, it } from 'vitest';
import { POST as postReply } from '../../app/api/bottles/[id]/reply/route';
import { setApiDependencies, type BottleRepository, type NotifyInput, type NotifyResult, type PiPlatform, type SessionStore } from '../../lib/auth/session';
import { createBottle, type BottleRecord, type NewBottleInput } from '../../lib/bottle/domain';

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

function setup(options: { transactional?: boolean; attachFails?: boolean; notifyMode?: 'ok' | 'throw' } = {}) {
  const bottles = new Map<string, BottleRecord>();
  const notifyCalls: NotifyInput[] = [];
  const insertCalls: NewBottleInput[] = [];
  const attachReplyCalls: Array<{ id: string; reply: BottleRecord['reply']; replyBottleId: string }> = [];
  let transactionRuns = 0;
  let current = { uid: RECIPIENT, username: 'bob' };

  const base: BottleRepository = {
    async insert(input) {
      insertCalls.push(input);
      const record = createBottle(input, () => AT);
      bottles.set(record.id, record);
      return record;
    },
    async findById(id) {
      return bottles.get(id) ?? null;
    },
    async listForUser() {
      return [...bottles.values()];
    },
    async markOpened() {
      return null;
    },
    async attachReply(id, reply, replyBottleId) {
      attachReplyCalls.push({ id, reply, replyBottleId });
      if (options.attachFails === true) {
        return null;
      }
      const original = bottles.get(id);
      if (original === undefined) {
        return null;
      }
      const attached: BottleRecord = { ...original, status: 'replied', reply, replyBottleId };
      bottles.set(id, attached);
      return attached;
    },
    async findState() {
      return null;
    },
  };

  const repository = options.transactional === true
    ? {
        ...base,
        async withTransaction(work: () => Promise<void>): Promise<void> {
          transactionRuns += 1;
          await work();
        },
      }
    : base;

  const piPlatform: PiPlatform = {
    async verifyAccessToken() {
      return current;
    },
    async notify(input: NotifyInput): Promise<NotifyResult> {
      notifyCalls.push(input);
      if (options.notifyMode === 'throw') {
        throw new Error('Pi notify is down');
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

  setApiDependencies({ piPlatform, sessionStore, bottleRepository: repository });
  return {
    bottles,
    notifyCalls,
    insertCalls,
    attachReplyCalls,
    transactionRuns: () => transactionRuns,
    setUser(uid: string, username: string) {
      current = { uid, username };
    },
  };
}

function replyRequest(url: string, body: unknown, authenticated = true): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (authenticated) {
    headers.cookie = 'pi_session=valid';
  }
  return new Request(url, { method: 'POST', headers, body: JSON.stringify(body) });
}

function params(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

describe('reply route', () => {
  it('requires a Pi session', async () => {
    setup();
    const response = await postReply(
      replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'thanks' }, false),
      params('b-1'),
    );
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe('unauthenticated');
  });

  it('validates text to 1..500 characters', async () => {
    setup();
    const empty = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: '' }), params('b-1'));
    expect(empty.status).toBe(400);
    expect((await empty.json()).code).toBe('invalid_input');

    const tooLong = await postReply(
      replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'x'.repeat(501) }),
      params('b-1'),
    );
    expect(tooLong.status).toBe(400);
    expect((await tooLong.json()).code).toBe('invalid_input');
  });

  it('uses the session identity, marks the original replied and creates the return bottle', async () => {
    const { bottles, notifyCalls, insertCalls, attachReplyCalls, transactionRuns } = setup();
    bottles.set('b-1', fixture());

    const response = await postReply(
      replyRequest('http://localhost/api/bottles/b-1/reply', {
        text: 'thanks!',
        authorUid: 'P99999999',
        authorUsername: 'spoofed',
      }),
      params('b-1'),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      original: BottleRecord;
      replyBottle: BottleRecord;
      notify: { delivered: boolean; error?: string };
    };
    expect(body.original.status).toBe('replied');
    expect(body.original.reply).toEqual({
      text: 'thanks!',
      authorUid: RECIPIENT,
      authorUsername: 'bob',
      createdAt: expect.any(String),
    });
    expect(body.original.replyBottleId).toBe(body.replyBottle.id);
    expect(body.replyBottle).toMatchObject({
      senderUid: RECIPIENT,
      senderUsername: 'bob',
      recipientUid: SENDER,
      note: 'thanks!',
      replyToId: 'b-1',
      status: 'sent',
    });
    expect(bottles.has(body.replyBottle.id)).toBe(true);
    expect(body.replyBottle.id).toBe(body.original.replyBottleId);
    expect(bottles.get('b-1')?.replyBottleId).toBe(body.replyBottle.id);
    expect(insertCalls).toEqual([
      {
        senderUid: RECIPIENT,
        senderUsername: 'bob',
        recipientUid: SENDER,
        note: 'thanks!',
        replyToId: 'b-1',
      },
    ]);
    expect(bottles.get('b-1')?.status).toBe('replied');
    expect(notifyCalls).toEqual([
      {
        userUid: SENDER,
        title: 'Your bottle came back',
        body: 'bob replied to your bottle',
        subroute: '/shore?replied=b-1',
      },
    ]);
    expect(attachReplyCalls).toEqual([
      {
        id: 'b-1',
        reply: {
          text: 'thanks!',
          authorUid: RECIPIENT,
          authorUsername: 'bob',
          createdAt: body.original.reply?.createdAt ?? '',
        },
        replyBottleId: body.replyBottle.id,
      },
    ]);
    expect(body.notify).toEqual({ delivered: true });
    expect(transactionRuns()).toBe(0);
  });

  it('runs the insert and attachReply inside withTransaction when the repository supports it', async () => {
    const { bottles, transactionRuns } = setup({ transactional: true });
    bottles.set('b-1', fixture());

    const response = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'ok' }), params('b-1'));
    expect(response.status).toBe(200);
    expect(transactionRuns()).toBe(1);
    expect(bottles.get('b-1')?.status).toBe('replied');
  });

  it('returns 409 without half-replying the original when attachReply fails', async () => {
    const { bottles, insertCalls } = setup({ attachFails: true });
    bottles.set('b-1', fixture());

    const response = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'ok' }), params('b-1'));
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('conflict');
    expect(insertCalls).toHaveLength(1);
    expect(bottles.get('b-1')).toMatchObject({ status: 'sent', reply: null });
  });

  it('rejects non-recipients, already-replied bottles and missing bottles', async () => {
    const { bottles, setUser } = setup();
    bottles.set('b-1', fixture());
    setUser(OUTSIDER, 'carol');
    const forbidden = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'ok' }), params('b-1'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe('forbidden');

    const missing = await postReply(replyRequest('http://localhost/api/bottles/nope/reply', { text: 'ok' }), params('nope'));
    expect(missing.status).toBe(404);

    const replied = setup();
    replied.bottles.set('b-1', fixture({ status: 'replied' }));
    const done = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'ok' }), params('b-1'));
    expect(done.status).toBe(403);
  });

  it('keeps a successful reply when the notification fails', async () => {
    const { bottles, notifyCalls } = setup({ notifyMode: 'throw' });
    bottles.set('b-1', fixture());

    const response = await postReply(replyRequest('http://localhost/api/bottles/b-1/reply', { text: 'ok' }), params('b-1'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { notify: { delivered: boolean; error?: string } };
    expect(body.notify.delivered).toBe(false);
    expect(body.notify.error).toBe('Pi notify is down');
    expect(bottles.get('b-1')?.status).toBe('replied');
    expect(notifyCalls).toHaveLength(1);
  });
});
