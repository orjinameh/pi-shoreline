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
