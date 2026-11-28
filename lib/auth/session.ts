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

interface PiShorelineGlobals {
  __piShorelineApiDependencies__?: ApiDependencies;
}

// Next.js bundles instrumentation separately from route handlers. Module-level
// state is therefore not shared in a production build; globalThis is.
const globals = globalThis as typeof globalThis & PiShorelineGlobals;

/** Called by the server composition root at boot and by unit tests with mocks. */
export function setApiDependencies(dependencies: ApiDependencies): void {
  globals.__piShorelineApiDependencies__ = dependencies;
}

export function getApiDependencies(): ApiDependencies {
  const dependencies = globals.__piShorelineApiDependencies__;
  if (dependencies === undefined) {
    throw new Error('API dependencies are not configured; call setApiDependencies at boot');
  }
  return dependencies;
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
