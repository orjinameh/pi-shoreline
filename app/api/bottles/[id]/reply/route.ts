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

async function commitReply(repository: BottleRepository, pair: ReplyPair): Promise<BottleRecord> {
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

  let saved: BottleRecord | null = null;
  const work = async (): Promise<void> => {
    saved = await repository.insert(insertInput);
    const attached = await repository.attachReply(pair.original.id, reply, saved.id);
    if (attached === null) {
      throw new Error('Original bottle was not attached to its reply');
    }
  };

  const transactional = repository as unknown as {
    withTransaction?: (work: () => Promise<void>) => Promise<void>;
  };
  if (typeof transactional.withTransaction === 'function') {
    await transactional.withTransaction(work);
  } else {
    await work();
  }

  if (saved === null) {
    throw new Error('Reply bottle was not persisted');
  }
  return saved;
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

  let saved: BottleRecord;
  try {
    saved = await commitReply(bottleRepository, pair);
  } catch {
    return errorResponse(409, 'Reply could not be stored with its return bottle', 'conflict');
  }

  const originalWithReplyId: BottleRecord = { ...pair.original, replyBottleId: saved.id };
  const replyBottleWithSavedId: BottleRecord = { ...pair.replyBottle, id: saved.id };

  let notify: { delivered: boolean; error?: string };
  try {
    notify = await piPlatform.notify({
      userUid: originalWithReplyId.senderUid,
      title: 'Your bottle came back',
      body: `${originalWithReplyId.reply?.authorUsername ?? 'A Pioneer'} replied to your bottle`,
      subroute: `/shore?replied=${originalWithReplyId.id}`,
    });
  } catch (error) {
    notify = { delivered: false, error: error instanceof Error ? error.message : 'Notification failed' };
  }

  return Response.json({ original: originalWithReplyId, replyBottle: replyBottleWithSavedId, notify });
}
