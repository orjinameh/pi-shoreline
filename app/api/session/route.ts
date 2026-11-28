import { getSession } from '../../../lib/auth/session';

export async function GET(request: Request): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return Response.json({ user: null });
  }
  return Response.json({ uid: session.uid, username: session.username });
}
