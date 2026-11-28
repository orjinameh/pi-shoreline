import { z } from 'zod';
import { errorResponse, getApiDependencies, sessionCookieHeader } from '../../../../lib/auth/session';

const verifySchema = z.object({ accessToken: z.string().min(1) });

export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse(400, 'Body must be JSON', 'invalid_input');
  }

  const parsed = verifySchema.safeParse(raw);
  if (!parsed.success) {
    return errorResponse(400, 'accessToken must be a non-empty string', 'invalid_input');
  }

  const { piPlatform, sessionStore } = getApiDependencies();
  let identity: { uid: string; username: string };
  try {
    identity = await piPlatform.verifyAccessToken(parsed.data.accessToken);
  } catch {
    return errorResponse(502, 'Pi identity service unavailable', 'upstream_unavailable');
  }

  const session = await sessionStore.create(identity);
  return new Response(JSON.stringify({ uid: identity.uid, username: identity.username }), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'set-cookie': sessionCookieHeader(session.token, process.env.NODE_ENV === 'production'),
    },
  });
}
