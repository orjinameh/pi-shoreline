import { getSession } from '../../../lib/auth/session';

export async function GET(request: Request): Promise<Response> {
  const session = await getSession(request);
  if (session === null) {
    return Response.json({ authenticated: false, publicBottleCount: 0, user: null });
  }
  return Response.json({
    authenticated: true,
    uid: session.uid,
    username: session.username,
    publicBottleCount: 0,
    user: { uid: session.uid, username: session.username },
  });
}
