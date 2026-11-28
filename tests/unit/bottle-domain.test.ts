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
