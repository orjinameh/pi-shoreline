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
