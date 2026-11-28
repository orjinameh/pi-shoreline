# Domain and API Implementation Plan

**Goal:** Implement the pure bottle transitions and the complete Pi-authenticated server API for send, inbox, detail, open, reply, state polling and retryable notifications, backed by the canonical contracts in the approved spec.

**Architecture:** Pure domain functions in `lib/bottle/domain.ts` own all status and ownership rules; route handlers in `app/api/**` are thin adapters that parse input with Zod, resolve the session cookie through `lib/auth/session.ts`, call the domain, and persist through the injected `BottleRepository`. `lib/auth/session.ts` is the shared runtime dependency registry: every route imports `getSession` and `getApiDependencies` from it, and the foundation composition root registers the concrete Pi platform, session store and repository with `setApiDependencies` before the first request (unit tests call the same setter with mocks). Reply persistence uses an optional `withTransaction` capability on the repository when present and falls back to sequential insert-then-attach with a 409 on partial failure; notifications are always best-effort and never fail a send or reply.

**Tech Stack:** Node ≥ 20, TypeScript strict/ESM, Next.js ^15.1 App Router, mongodb ^6.12, Zod ^3.23, Vitest ^2.1, mongodb-memory-server ^10.1. The foundation plan supplies the `test:unit` npm script, the config/Pi/repository/session-store contracts and fixtures; the gates below invoke Vitest directly with that config.

**Source spec:** docs/superpowers/specs/2026-11-28-pi-shoreline-design.md

---

### Task 2.1: Pure bottle domain transitions and ownership checks

**Files:**
- Create: `lib/bottle/domain.ts`
- Test: `tests/unit/bottle-domain.test.ts`

**Depends on:** Task 1.1, Task 1.3
**Effort:** high
**Model tier:** top
**Provides:** `function createBottle(input: NewBottleInput, now: () => string): BottleRecord`, `function assertCanOpen(bottle: BottleRecord, uid: string): void`, `function assertCanReply(bottle: BottleRecord, uid: string): void`, `function openBottle(bottle: BottleRecord, at: string): BottleRecord`, `function replyToBottle(bottle: BottleRecord, input: { text: string; authorUid: string; authorUsername: string; at: string; replyBottleId: string }): { original: BottleRecord; replyBottle: BottleRecord }`, `function buildInbox(bottles: BottleRecord[], uid: string): { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] }`
**Requires:** `interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }`, `interface NewBottleInput { senderUid: string; senderUsername: string; recipientUid: string; note: string; replyToId?: string | null }`, `test:unit`

- [ ] **Step 1: Write the failing test**

`tests/unit/bottle-domain.test.ts`:

```ts
// Requires (verbatim from spec §6, supplied by Task 1.3 and test:unit):
// interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
// interface NewBottleInput { senderUid: string; senderUsername: string; recipientUid: string; note: string; replyToId?: string | null }
// test:unit
import { describe, expect, it } from 'vitest';
import {
  assertCanOpen,
  assertCanReply,
  buildInbox,
  createBottle,
  DomainError,
  openBottle,
  replyToBottle,
  type BottleRecord,
} from '../../lib/bottle/domain';

const NOW = '2026-11-28T12:00:00.000Z';
const SENDER = 'P11111111';
const RECIPIENT = 'P22222222';

function fixture(overrides: Partial<BottleRecord> = {}): BottleRecord {
  return {
    id: 'b-1',
    senderUid: SENDER,
    senderUsername: 'alice',
    recipientUid: RECIPIENT,
    note: 'hello shore',
    status: 'sent',
    createdAt: NOW,
    openedAt: null,
    reply: null,
    replyBottleId: null,
    replyToId: null,
    ...overrides,
  };
}

function forbiddenFrom(run: () => void): void {
  let caught: unknown = null;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(DomainError);
  expect((caught as DomainError).code).toBe('forbidden');
}

describe('bottle domain', () => {
  it('createBottle builds a sent record from the input and injected clock', () => {
    const record = createBottle(
      {
        senderUid: SENDER,
        senderUsername: 'alice',
        recipientUid: RECIPIENT,
        note: 'hello shore',
        replyToId: 'b-0',
      },
      () => NOW,
    );

    expect(record).toMatchObject({
      senderUid: SENDER,
      senderUsername: 'alice',
      recipientUid: RECIPIENT,
      note: 'hello shore',
      status: 'sent',
      createdAt: NOW,
      openedAt: null,
      reply: null,
      replyBottleId: null,
      replyToId: 'b-0',
    });
    expect(record.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('createBottle normalizes a missing replyToId to null', () => {
    const record = createBottle(
      { senderUid: SENDER, senderUsername: 'alice', recipientUid: RECIPIENT, note: 'first' },
      () => NOW,
    );
    expect(record.replyToId).toBeNull();
    expect(record.status).toBe('sent');
  });

  it('assertCanOpen permits only the recipient while sent or opened', () => {
    expect(() => assertCanOpen(fixture(), RECIPIENT)).not.toThrow();
    expect(() => assertCanOpen(fixture({ status: 'opened', openedAt: NOW }), RECIPIENT)).not.toThrow();
    forbiddenFrom(() => assertCanOpen(fixture(), SENDER));
    forbiddenFrom(() => assertCanOpen(fixture({ status: 'replied' }), RECIPIENT));
  });

  it('assertCanReply permits only the recipient while sent or opened', () => {
    expect(() => assertCanReply(fixture(), RECIPIENT)).not.toThrow();
    expect(() => assertCanReply(fixture({ status: 'opened', openedAt: NOW }), RECIPIENT)).not.toThrow();
    forbiddenFrom(() => assertCanReply(fixture(), SENDER));
    forbiddenFrom(() => assertCanReply(fixture({ status: 'replied' }), RECIPIENT));
  });

  it('openBottle marks status opened and timestamps without mutating the input', () => {
    const original = fixture();
    const opened = openBottle(original, '2026-11-28T12:05:00.000Z');
    expect(opened.status).toBe('opened');
    expect(opened.openedAt).toBe('2026-11-28T12:05:00.000Z');
    expect(original.status).toBe('sent');
    expect(original.openedAt).toBeNull();
  });

  it('replyToBottle marks the original replied and creates the return bottle with the supplied id', () => {
    const original = fixture({ status: 'opened', openedAt: NOW });
    const result = replyToBottle(original, {
      text: 'got it, thanks!',
      authorUid: RECIPIENT,
      authorUsername: 'bob',
      at: '2026-11-28T12:10:00.000Z',
      replyBottleId: 'reply-1',
    });

    expect(result.original.status).toBe('replied');
    expect(result.original.reply).toEqual({
      text: 'got it, thanks!',
      authorUid: RECIPIENT,
      authorUsername: 'bob',
      createdAt: '2026-11-28T12:10:00.000Z',
    });
    expect(result.original.replyBottleId).toBe('reply-1');
    expect(result.replyBottle).toMatchObject({
      id: 'reply-1',
      senderUid: RECIPIENT,
      senderUsername: 'bob',
      recipientUid: SENDER,
      note: 'got it, thanks!',
      replyToId: 'b-1',
      status: 'sent',
      createdAt: '2026-11-28T12:10:00.000Z',
    });
    expect(original.status).toBe('opened');
  });

  it('buildInbox partitions sent, received and replied by uid', () => {
    const bottles: BottleRecord[] = [
      fixture({ id: 'sent-1' }),
      fixture({ id: 'received-1', senderUid: 'P33333333', senderUsername: 'carol', recipientUid: SENDER }),
      fixture({ id: 'replied-1', status: 'replied', replyBottleId: 'reply-1' }),
      fixture({ id: 'other-1', senderUid: 'P33333333', senderUsername: 'carol', recipientUid: 'P44444444' }),
    ];

    expect(buildInbox(bottles, SENDER)).toEqual({
      sent: [bottles[0]],
      received: [bottles[1]],
      replied: [bottles[2]],
    });
  });
});
```

- [ ] **Step 2: Run to confirm it fails**

Run: `npx vitest run tests/unit/bottle-domain.test.ts`
Expected: FAIL — "Failed to resolve import ../../lib/bottle/domain"

- [ ] **Step 3: Minimal implementation**

`lib/bottle/domain.ts`:

```ts
export type BottleStatus = 'sent' | 'opened' | 'replied';

export interface BottleReply {
  text: string;
  authorUid: string;
  authorUsername: string;
  createdAt: string;
}

export interface BottleRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  status: BottleStatus;
  createdAt: string;
  openedAt: string | null;
  reply: BottleReply | null;
  replyBottleId: string | null;
  replyToId: string | null;
}

export interface NewBottleInput {
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  replyToId?: string | null;
}

export class DomainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

export function createBottle(input: NewBottleInput, now: () => string): BottleRecord {
  return {
    id: crypto.randomUUID(),
    senderUid: input.senderUid,
    senderUsername: input.senderUsername,
    recipientUid: input.recipientUid,
    note: input.note,
    status: 'sent',
    createdAt: now(),
    openedAt: null,
    reply: null,
    replyBottleId: null,
    replyToId: input.replyToId ?? null,
  };
}

function assertOwnedByRecipient(bottle: BottleRecord, uid: string, action: string): void {
  if (bottle.recipientUid !== uid || (bottle.status !== 'sent' && bottle.status !== 'opened')) {
    throw new DomainError('forbidden', `Only the recipient may ${action} this bottle`);
  }
}

export function assertCanOpen(bottle: BottleRecord, uid: string): void {
  assertOwnedByRecipient(bottle, uid, 'open');
}

export function assertCanReply(bottle: BottleRecord, uid: string): void {
  assertOwnedByRecipient(bottle, uid, 'reply to');
}

export function openBottle(bottle: BottleRecord, at: string): BottleRecord {
  return { ...bottle, status: 'opened', openedAt: bottle.openedAt ?? at };
}

export function replyToBottle(
  bottle: BottleRecord,
  input: { text: string; authorUid: string; authorUsername: string; at: string; replyBottleId: string },
): { original: BottleRecord; replyBottle: BottleRecord } {
  const original: BottleRecord = {
    ...bottle,
    status: 'replied',
    reply: {
      text: input.text,
      authorUid: input.authorUid,
      authorUsername: input.authorUsername,
      createdAt: input.at,
    },
    replyBottleId: input.replyBottleId,
  };

  const generated = createBottle(
    {
      senderUid: input.authorUid,
      senderUsername: input.authorUsername,
      recipientUid: bottle.senderUid,
      note: input.text,
      replyToId: bottle.id,
    },
    () => input.at,
  );
  const replyBottle: BottleRecord = { ...generated, id: input.replyBottleId };

  return { original, replyBottle };
}

export function buildInbox(
  bottles: BottleRecord[],
  uid: string,
): { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] } {
  return {
    sent: bottles.filter((bottle) => bottle.senderUid === uid && bottle.status !== 'replied'),
    received: bottles.filter((bottle) => bottle.recipientUid === uid && bottle.status !== 'replied'),
    replied: bottles.filter((bottle) => bottle.senderUid === uid && bottle.status === 'replied'),
  };
}
```

- [ ] **Step 4: Run to confirm it passes**

Run: `npx vitest run tests/unit/bottle-domain.test.ts`
Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below. This step stays in the task block only so the plan reads end-to-end; the executor never runs git.
Message: `feat(domain): add bottle transitions and ownership checks`

---

### Task 2.2: Pi session enforcement and auth routes

**Files:**
- Create: `lib/auth/session.ts`
- Create: `app/api/auth/verify/route.ts`
- Create: `app/api/session/route.ts`
- Test: `tests/unit/auth-route.test.ts`

**Depends on:** Task 1.1, Task 1.4, Task 2.1
**Effort:** high
**Model tier:** top
**Provides:** `function getSession(request: Request): Promise<SessionRecord | null>`, `function getApiDependencies(): ApiDependencies`, `function setApiDependencies(deps: ApiDependencies): void`, `POST /api/auth/verify`, `GET /api/session`
**Requires:** `interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }`, `interface SessionStore { create(identity: PiIdentity): Promise<SessionRecord>; get(token: string): Promise<SessionRecord | null>; }`, `test:unit`

- [ ] **Step 1: Write the failing test**

`tests/unit/auth-route.test.ts`:

```ts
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
    process.env.NODE_ENV = 'production';
    try {
      const response = await verifyPost(verifyRequest({ accessToken: 'good-token' }));
      expect(response.status).toBe(200);
      expect(response.headers.get('set-cookie') ?? '').toContain('Secure');
    } finally {
      process.env.NODE_ENV = original;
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
    expect(await authed.json()).toEqual({ uid: 'P12345678', username: 'alice' });

    const guest = await sessionGet(new Request('http://localhost/api/session'));
    expect(guest.status).toBe(200);
    expect(await guest.json()).toEqual({ user: null });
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
```

- [ ] **Step 2: Run to confirm it fails**

Run: `npx vitest run tests/unit/auth-route.test.ts`
Expected: FAIL — "Failed to resolve import ../../app/api/auth/verify/route"

- [ ] **Step 3: Minimal implementation**

`lib/auth/session.ts`:

```ts
export type PiMode = 'sandbox' | 'mock';

export interface PiIdentity {
  uid: string;
  username: string;
}

export interface NotifyInput {
  userUid: string;
  title: string;
  body: string;
  subroute: string;
}

export interface NotifyResult {
  delivered: boolean;
  error?: string;
}

export interface PiPlatform {
  verifyAccessToken(accessToken: string): Promise<PiIdentity>;
  notify(input: NotifyInput): Promise<NotifyResult>;
}

export type BottleStatus = 'sent' | 'opened' | 'replied';

export interface BottleReply {
  text: string;
  authorUid: string;
  authorUsername: string;
  createdAt: string;
}

export interface BottleRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  status: BottleStatus;
  createdAt: string;
  openedAt: string | null;
  reply: BottleReply | null;
  replyBottleId: string | null;
  replyToId: string | null;
}

export interface NewBottleInput {
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  replyToId?: string | null;
}

export interface BottleState {
  status: BottleStatus;
  reply: BottleReply | null;
  replyBottleId: string | null;
  updatedAt: string;
}

export interface BottleRepository {
  insert(input: NewBottleInput): Promise<BottleRecord>;
  findById(id: string): Promise<BottleRecord | null>;
  listForUser(uid: string): Promise<BottleRecord[]>;
  markOpened(id: string, at: string): Promise<BottleRecord | null>;
  attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>;
  findState(id: string): Promise<BottleState | null>;
}

export interface SessionRecord {
  token: string;
  uid: string;
  username: string;
  expiresAt: string;
}

export interface SessionStore {
  create(identity: PiIdentity): Promise<SessionRecord>;
  get(token: string): Promise<SessionRecord | null>;
}

export interface ApiDependencies {
  piPlatform: PiPlatform;
  sessionStore: SessionStore;
  bottleRepository: BottleRepository;
}

export const SESSION_COOKIE = 'pi_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

let activeDependencies: ApiDependencies | null = null;

/** Called by the server composition root at boot and by unit tests with mocks. */
export function setApiDependencies(dependencies: ApiDependencies): void {
  activeDependencies = dependencies;
}

export function getApiDependencies(): ApiDependencies {
  if (activeDependencies === null) {
    throw new Error('API dependencies are not configured; call setApiDependencies at boot');
  }
  return activeDependencies;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (header === null) {
    return null;
  }
  for (const segment of header.split(';')) {
    const separator = segment.indexOf('=');
    if (separator === -1) {
      continue;
    }
    if (segment.slice(0, separator).trim() === name) {
      return decodeURIComponent(segment.slice(separator + 1).trim());
    }
  }
  return null;
}

export async function getSession(request: Request): Promise<SessionRecord | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (token === null || token === '') {
    return null;
  }
  const session = await getApiDependencies().sessionStore.get(token);
  if (session === null || Date.parse(session.expiresAt) <= Date.now()) {
    return null;
  }
  return session;
}

export function sessionCookieHeader(token: string, production: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (production) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function errorResponse(status: number, error: string, code: string): Response {
  return Response.json({ error, code }, { status });
}
```

`app/api/auth/verify/route.ts`:

```ts
import { z } from 'zod';
import { errorResponse, getApiDependencies, sessionCookieHeader } from '../../../../lib/auth/session';

const verifySchema = z.object({ accessToken: z.string().min(1) });

export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse(400, 'Body must be JSON', 'invalid_input');
  }

  const parsed = verifySchema.safeParse(raw);
  if (!parsed.success) {
    return errorResponse(400, 'accessToken must be a non-empty string', 'invalid_input');
  }

  const { piPlatform, sessionStore } = getApiDependencies();
  let identity: { uid: string; username: string };
  try {
    identity = await piPlatform.verifyAccessToken(parsed.data.accessToken);
  } catch {
    return errorResponse(502, 'Pi identity service unavailable', 'upstream_unavailable');
  }

  const session = await sessionStore.create(identity);
  return new Response(JSON.stringify({ uid: identity.uid, username: identity.username }), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'set-cookie': sessionCookieHeader(session.token, process.env.NODE_ENV === 'production'),
    },
  });
}
```

`app/api/session/route.ts`:

```ts
import { getSession } from '../../../lib/auth/session';

export async function GET(request: Request): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return Response.json({ user: null });
  }
  return Response.json({ uid: session.uid, username: session.username });
}
```

- [ ] **Step 4: Run to confirm it passes**

Run: `npx vitest run tests/unit/auth-route.test.ts`
Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below. This step stays in the task block only so the plan reads end-to-end; the executor never runs git.
Message: `feat(api): add Pi token verification and session routes`

---

### Task 2.3: Send, inbox, detail and open routes

**Files:**
- Create: `app/api/bottles/route.ts`
- Create: `app/api/bottles/[id]/route.ts`
- Create: `app/api/bottles/[id]/open/route.ts`
- Test: `tests/unit/bottle-routes.test.ts`

**Depends on:** Task 1.3, Task 1.4, Task 2.1, Task 2.2
**Effort:** high
**Model tier:** top
**Provides:** `POST /api/bottles`, `GET /api/bottles`, `GET /api/bottles/:id`, `POST /api/bottles/:id/open`
**Requires:** `function createBottle(input: NewBottleInput, now: () => string): BottleRecord`, `function assertCanOpen(bottle: BottleRecord, uid: string): void`, `function openBottle(bottle: BottleRecord, at: string): BottleRecord`, `function buildInbox(bottles: BottleRecord[], uid: string): { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] }`, `function getSession(request: Request): Promise<SessionRecord | null>`, `interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }`, `interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }`

- [ ] **Step 1: Write the failing test**

`tests/unit/bottle-routes.test.ts`:

```ts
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
      fixture({ id: 'sent-1' }),
      fixture({ id: 'received-1', senderUid: OUTSIDER, senderUsername: 'carol', recipientUid: SENDER }),
      fixture({ id: 'replied-1', status: 'replied', replyBottleId: 'reply-1' }),
    ];
    setup(seeds);
    const response = await getInbox(authed('http://localhost/api/bottles'));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] };
    expect(body.sent.map((bottle) => bottle.id)).toEqual(['sent-1']);
    expect(body.received.map((bottle) => bottle.id)).toEqual(['received-1']);
    expect(body.replied.map((bottle) => bottle.id)).toEqual(['replied-1']);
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
```

- [ ] **Step 2: Run to confirm it fails**

Run: `npx vitest run tests/unit/bottle-routes.test.ts`
Expected: FAIL — "Failed to resolve import ../../app/api/bottles/route"

- [ ] **Step 3: Minimal implementation**

`app/api/bottles/route.ts`:

```ts
import { z } from 'zod';
import { errorResponse, getApiDependencies, getSession } from '../../../lib/auth/session';
import { buildInbox, createBottle } from '../../../lib/bottle/domain';

const sendSchema = z.object({
  note: z.string().min(1).max(500),
  recipientUid: z.string().regex(/^P\d{8,}$/),
});

export async function POST(request: Request): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to send a bottle', 'unauthenticated');
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse(400, 'Body must be JSON', 'invalid_input');
  }

  const parsed = sendSchema.safeParse(raw);
  if (!parsed.success) {
    return errorResponse(400, 'note must be 1..500 characters and recipientUid must match /^P\\d{8,}$/', 'invalid_input');
  }

  const { bottleRepository, piPlatform } = getApiDependencies();
  const pending = createBottle(
    {
      senderUid: session.uid,
      senderUsername: session.username,
      recipientUid: parsed.data.recipientUid,
      note: parsed.data.note,
    },
    () => new Date().toISOString(),
  );
  const saved = await bottleRepository.insert({
    senderUid: pending.senderUid,
    senderUsername: pending.senderUsername,
    recipientUid: pending.recipientUid,
    note: pending.note,
    replyToId: pending.replyToId,
  });

  let notify: { delivered: boolean; error?: string };
  try {
    notify = await piPlatform.notify({
      userUid: saved.recipientUid,
      title: 'A bottle washed ashore',
      body: `${saved.senderUsername} sent you a note`,
      subroute: `/bottle/${saved.id}`,
    });
  } catch (error) {
    notify = { delivered: false, error: error instanceof Error ? error.message : 'Notification failed' };
  }

  return Response.json({ bottle: saved, notify });
}

export async function GET(request: Request): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to see your inbox', 'unauthenticated');
  }
  const bottles = await getApiDependencies().bottleRepository.listForUser(session.uid);
  return Response.json(buildInbox(bottles, session.uid));
}
```

`app/api/bottles/[id]/route.ts`:

```ts
import { errorResponse, getApiDependencies, getSession } from '../../../../lib/auth/session';
import { assertCanOpen, DomainError } from '../../../../lib/bottle/domain';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to open a bottle', 'unauthenticated');
  }

  const { id } = await context.params;
  const bottle = await getApiDependencies().bottleRepository.findById(id);
  if (bottle === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }

  try {
    assertCanOpen(bottle, session.uid);
  } catch (error) {
    if (error instanceof DomainError && error.code === 'forbidden') {
      return errorResponse(403, 'Only the recipient may open this bottle', 'forbidden');
    }
    throw error;
  }

  return Response.json({ bottle });
}
```

`app/api/bottles/[id]/open/route.ts`:

```ts
import { errorResponse, getApiDependencies, getSession } from '../../../../../lib/auth/session';
import { assertCanOpen, DomainError } from '../../../../../lib/bottle/domain';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to open a bottle', 'unauthenticated');
  }

  const { id } = await context.params;
  const repository = getApiDependencies().bottleRepository;
  const bottle = await repository.findById(id);
  if (bottle === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }

  try {
    assertCanOpen(bottle, session.uid);
  } catch (error) {
    if (error instanceof DomainError && error.code === 'forbidden') {
      return errorResponse(403, 'Only the recipient may open this bottle', 'forbidden');
    }
    throw error;
  }

  const opened = await repository.markOpened(id, new Date().toISOString());
  if (opened === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }
  return Response.json({ bottle: opened });
}
```

- [ ] **Step 4: Run to confirm it passes**

Run: `npx vitest run tests/unit/bottle-routes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below. This step stays in the task block only so the plan reads end-to-end; the executor never runs git.
Message: `feat(api): add send, inbox, detail and open bottle routes`

---

### Task 2.4: Reply route with atomic two-sided record

**Files:**
- Create: `app/api/bottles/[id]/reply/route.ts`
- Test: `tests/unit/reply-route.test.ts`

**Depends on:** Task 1.3, Task 1.4, Task 2.1, Task 2.2, Task 2.3
**Effort:** xhigh
**Model tier:** top
**Provides:** `POST /api/bottles/:id/reply`
**Requires:** `function assertCanReply(bottle: BottleRecord, uid: string): void`, `function replyToBottle(bottle: BottleRecord, input: { text: string; authorUid: string; authorUsername: string; at: string; replyBottleId: string }): { original: BottleRecord; replyBottle: BottleRecord }`, `function getSession(request: Request): Promise<SessionRecord | null>`, `interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }`, `interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }`

- [ ] **Step 1: Write the failing test**

`tests/unit/reply-route.test.ts`:

```ts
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
    const { bottles, notifyCalls, insertCalls, transactionRuns } = setup();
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
    const { setUser } = setup();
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
```

- [ ] **Step 2: Run to confirm it fails**

Run: `npx vitest run tests/unit/reply-route.test.ts`
Expected: FAIL — "Failed to resolve import ../../app/api/bottles/[id]/reply/route"

- [ ] **Step 3: Minimal implementation**

`app/api/bottles/[id]/reply/route.ts`:

```ts
import { z } from 'zod';
import { errorResponse, getApiDependencies, getSession } from '../../../../../lib/auth/session';
import {
  assertCanReply,
  DomainError,
  replyToBottle,
  type BottleRecord,
  type NewBottleInput,
} from '../../../../../lib/bottle/domain';
import type { BottleRepository } from '../../../../../lib/auth/session';

const replySchema = z.object({ text: z.string().min(1).max(500) });

interface ReplyPair {
  original: BottleRecord;
  replyBottle: BottleRecord;
}

async function commitReply(repository: BottleRepository, pair: ReplyPair): Promise<void> {
  const reply = pair.original.reply;
  if (reply === null) {
    throw new Error('Reply record missing from the domain result');
  }

  const insertInput: NewBottleInput = {
    senderUid: pair.replyBottle.senderUid,
    senderUsername: pair.replyBottle.senderUsername,
    recipientUid: pair.replyBottle.recipientUid,
    note: pair.replyBottle.note,
    replyToId: pair.replyBottle.replyToId,
  };

  const work = async (): Promise<void> => {
    await repository.insert(insertInput);
    const attached = await repository.attachReply(pair.original.id, reply, pair.replyBottle.id);
    if (attached === null) {
      throw new Error('Original bottle was not attached to its reply');
    }
  };

  const transactional = repository as unknown as {
    withTransaction?: (work: () => Promise<void>) => Promise<void>;
  };
  if (typeof transactional.withTransaction === 'function') {
    await transactional.withTransaction(work);
    return;
  }
  await work();
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to reply', 'unauthenticated');
  }

  const { id } = await context.params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse(400, 'Body must be JSON', 'invalid_input');
  }

  const parsed = replySchema.safeParse(raw);
  if (!parsed.success) {
    return errorResponse(400, 'text must be 1..500 characters', 'invalid_input');
  }

  const { bottleRepository, piPlatform } = getApiDependencies();
  const original = await bottleRepository.findById(id);
  if (original === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }

  try {
    assertCanReply(original, session.uid);
  } catch (error) {
    if (error instanceof DomainError && error.code === 'forbidden') {
      return errorResponse(403, 'Only the recipient may reply to this bottle', 'forbidden');
    }
    throw error;
  }

  const replyBottleId = crypto.randomUUID();
  const pair = replyToBottle(original, {
    text: parsed.data.text,
    authorUid: session.uid,
    authorUsername: session.username,
    at: new Date().toISOString(),
    replyBottleId,
  });

  try {
    await commitReply(bottleRepository, pair);
  } catch {
    return errorResponse(409, 'Reply could not be stored with its return bottle', 'conflict');
  }

  let notify: { delivered: boolean; error?: string };
  try {
    notify = await piPlatform.notify({
      userUid: pair.original.senderUid,
      title: 'Your bottle came back',
      body: `${pair.original.reply?.authorUsername ?? 'A Pioneer'} replied to your bottle`,
      subroute: `/shore?replied=${pair.original.id}`,
    });
  } catch (error) {
    notify = { delivered: false, error: error instanceof Error ? error.message : 'Notification failed' };
  }

  return Response.json({ original: pair.original, replyBottle: pair.replyBottle, notify });
}
```

- [ ] **Step 4: Run to confirm it passes**

Run: `npx vitest run tests/unit/reply-route.test.ts`
Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below. This step stays in the task block only so the plan reads end-to-end; the executor never runs git.
Message: `feat(api): add identity-verified reply with durable return bottle`

---

### Task 2.5: State polling and retryable notification delivery

**Files:**
- Create: `app/api/bottles/[id]/state/route.ts`
- Create: `app/api/bottles/[id]/notify-retry/route.ts`
- Create: `instrumentation.ts`
- Test: `tests/unit/state-route.test.ts`

**Depends on:** Task 1.2, Task 1.3, Task 1.4, Task 2.2, Task 2.4
**Effort:** medium
**Model tier:** standard
**Provides:** `GET /api/bottles/:id/state`, `POST /api/bottles/:id/notify-retry`, `function register(): Promise<void>`
**Requires:** `function getSession(request: Request): Promise<SessionRecord | null>`, `function loadConfig(env: NodeJS.ProcessEnv): AppConfig`, `function createMongoRepository(uri: string): Promise<BottleRepository>`, `function createMockRepository(seed: BottleRecord[]): BottleRepository`, `function createRealPiPlatform(config: AppConfig): PiPlatform`, `function createMockPiPlatform(): PiPlatform`, `function createMongoSessionStore(uri: string): Promise<SessionStore>`, `function createMockSessionStore(): SessionStore`, `interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }`, `interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }`

- [ ] **Step 1: Write the failing test**

`tests/unit/state-route.test.ts`:

```ts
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
```

- [ ] **Step 2: Run to confirm it fails**

Run: `npx vitest run tests/unit/state-route.test.ts`
Expected: FAIL — "Failed to resolve import ../../app/api/bottles/[id]/state/route"

- [ ] **Step 3: Minimal implementation**

`app/api/bottles/[id]/state/route.ts`:

```ts
import { errorResponse, getApiDependencies, getSession } from '../../../../../lib/auth/session';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to check a bottle', 'unauthenticated');
  }

  const { id } = await context.params;
  const repository = getApiDependencies().bottleRepository;
  const bottle = await repository.findById(id);
  if (bottle === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }
  if (bottle.senderUid !== session.uid && bottle.recipientUid !== session.uid) {
    return errorResponse(403, 'This bottle does not belong to you', 'forbidden');
  }

  const state = await repository.findState(id);
  if (state === null) {
    return errorResponse(404, 'Bottle state not found', 'not_found');
  }

  return Response.json({
    status: state.status,
    reply: state.reply,
    replyBottleId: state.replyBottleId,
    updatedAt: state.updatedAt,
  });
}
```

`app/api/bottles/[id]/notify-retry/route.ts`:

```ts
import { errorResponse, getApiDependencies, getSession } from '../../../../../lib/auth/session';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return errorResponse(401, 'Sign in with Pi to retry a notification', 'unauthenticated');
  }

  const { id } = await context.params;
  const { bottleRepository, piPlatform } = getApiDependencies();
  const bottle = await bottleRepository.findById(id);
  if (bottle === null) {
    return errorResponse(404, 'Bottle not found', 'not_found');
  }
  if (bottle.senderUid !== session.uid && bottle.recipientUid !== session.uid) {
    return errorResponse(403, 'This bottle does not belong to you', 'forbidden');
  }
  if (bottle.reply === null) {
    return errorResponse(409, 'No reply is available to notify about', 'conflict');
  }

  let result: { delivered: boolean; error?: string };
  try {
    result = await piPlatform.notify({
      userUid: bottle.senderUid,
      title: 'Your bottle came back',
      body: `${bottle.reply.authorUsername} replied to your bottle`,
      subroute: `/shore?replied=${id}`,
    });
  } catch (error) {
    result = { delivered: false, error: error instanceof Error ? error.message : 'Notification failed' };
  }

  return Response.json(result);
}
```

`instrumentation.ts`:

```ts
import { setApiDependencies } from './lib/auth/session';
import { createMockRepository } from './lib/bottle/mock-repository';
import { createMongoRepository } from './lib/bottle/mongo-repository';
import { loadConfig } from './lib/config';
import { createMockPiPlatform } from './lib/pi/mock';
import { createRealPiPlatform } from './lib/pi/real';
import { createMockSessionStore } from './lib/session/mock-store';
import { createMongoSessionStore } from './lib/session/mongo-store';

export async function register(): Promise<void> {
  const config = loadConfig(process.env);
  if (config.piMode === 'mock') {
    setApiDependencies({
      piPlatform: createMockPiPlatform(),
      sessionStore: createMockSessionStore(),
      bottleRepository: createMockRepository([]),
    });
    return;
  }

  const [bottleRepository, sessionStore] = await Promise.all([
    createMongoRepository(config.mongoUri),
    createMongoSessionStore(config.mongoUri),
  ]);
  setApiDependencies({
    piPlatform: createRealPiPlatform(config),
    sessionStore,
    bottleRepository,
  });
}
```

- [ ] **Step 4: Run to confirm it passes**

Run: `npx vitest run tests/unit/state-route.test.ts`
Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below. This step stays in the task block only so the plan reads end-to-end; the executor never runs git.
Message: `feat(api): add reply-state polling and notification retry`
