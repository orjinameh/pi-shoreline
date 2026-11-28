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
