import type { AppConfig } from '../config';
import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from './platform';

export function createRealPiPlatform(config: AppConfig): PiPlatform {
  const baseUrl = config.piBaseUrl.replace(/\/$/, '');

  return {
    async verifyAccessToken(accessToken: string): Promise<PiIdentity> {
      const response = await fetch(`${baseUrl}/v2/me`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        throw new Error(`Pi /v2/me failed with status ${response.status}`);
      }
      const payload: unknown = await response.json();
      if (typeof payload !== 'object' || payload === null) {
        throw new Error('Pi /v2/me returned no object');
      }
      const fields = payload as { uid?: unknown; username?: unknown };
      if (
        typeof fields.uid !== 'string' ||
        typeof fields.username !== 'string' ||
        fields.uid.length === 0 ||
        fields.username.length === 0
      ) {
        throw new Error('Pi /v2/me returned missing uid or username');
      }
      return { uid: fields.uid, username: fields.username };
    },

    async notify(input: NotifyInput): Promise<NotifyResult> {
      if (!input.subroute.startsWith('/')) {
        return { delivered: false, error: 'subroute must start with /' };
      }
      const apiKey = config.piApiKey;
      if (apiKey === undefined || apiKey === '') {
        return { delivered: false, error: 'PI_API_KEY is not configured' };
      }
      try {
        const response = await fetch(`${baseUrl}/v2/in_app_notifications/notify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Key ${apiKey}`,
          },
          body: JSON.stringify({
            notifications: [
              {
                title: input.title,
                body: input.body,
                user_uid: input.userUid,
                subroute: input.subroute,
              },
            ],
          }),
        });
        if (!response.ok) {
          return { delivered: false, error: `Pi notify failed with status ${response.status}` };
        }
        return { delivered: true };
      } catch (error: unknown) {
        return {
          delivered: false,
          error: error instanceof Error ? error.message : 'Pi notify failed',
        };
      }
    },
  };
}
