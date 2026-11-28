import { randomBytes } from 'node:crypto';
import type { PiIdentity } from '../pi/platform';
import type { SessionRecord, SessionStore } from './types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function createMockSessionStore(): SessionStore {
  const sessions = new Map<string, SessionRecord>();
  return {
    async create(identity: PiIdentity): Promise<SessionRecord> {
      const record: SessionRecord = {
        token: randomBytes(32).toString('hex'),
        uid: identity.uid,
        username: identity.username,
        expiresAt: new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
      };
      sessions.set(record.token, record);
      return { ...record };
    },

    async get(token: string): Promise<SessionRecord | null> {
      const record = sessions.get(token);
      if (record === undefined || Date.parse(record.expiresAt) <= Date.now()) return null;
      return { ...record };
    },
  };
}
