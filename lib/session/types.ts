import type { PiIdentity } from '../pi/platform';

export interface SessionRecord {
  token: string;
  uid: string;
  username: string;
  expiresAt: string;
}

export interface SessionStore {
  create(identity: PiIdentity): Promise<SessionRecord>;
  get(token: string): Promise<SessionRecord | null>;
}
