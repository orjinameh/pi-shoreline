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
