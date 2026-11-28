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
  const records = await getApiDependencies().bottleRepository.listForUser(session.uid);
  const inbox = buildInbox(records, session.uid);
  const bottles = [...inbox.sent, ...inbox.received, ...inbox.replied].sort((a, b) => {
    const createdDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (createdDiff !== 0) {
      return createdDiff;
    }
    return a.id.localeCompare(b.id);
  });
  return Response.json({ ...inbox, bottles });
}
