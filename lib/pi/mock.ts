import fixtureData from '../../tests/fixtures/bottles.json';
import type { BottleRecord } from '../bottle/types';
import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from './platform';

const TOKEN_PREFIX = 'mock-token-';

export function mockTokenFor(uid: string): string {
  return `${TOKEN_PREFIX}${uid}`;
}

export function createMockPiPlatform(): PiPlatform {
  const identities: PiIdentity[] = [];
  for (const bottle of fixtureData as unknown as BottleRecord[]) {
    identities.push({ uid: bottle.senderUid, username: bottle.senderUsername });
    if (bottle.reply !== null) {
      identities.push({ uid: bottle.reply.authorUid, username: bottle.reply.authorUsername });
    }
  }
  const unique: PiIdentity[] = [...new Map(identities.map((identity): [string, PiIdentity] => [identity.uid, identity])).values()];

  return {
    async verifyAccessToken(accessToken: string): Promise<PiIdentity> {
      const uid = accessToken.startsWith(TOKEN_PREFIX) ? accessToken.slice(TOKEN_PREFIX.length) : accessToken;
      const exact = unique.find((identity) => identity.uid === uid);
      if (exact !== undefined) return { ...exact };
      const checksum = [...accessToken].reduce((sum, character) => sum + character.charCodeAt(0), 0);
      return { ...unique[checksum % unique.length] };
    },

    async notify(input: NotifyInput): Promise<NotifyResult> {
      if (!input.subroute.startsWith('/')) {
        return { delivered: false, error: 'subroute must start with /' };
      }
      if (!unique.some((identity) => identity.uid === input.userUid)) {
        return { delivered: false, error: 'unknown userUid in mock fixtures' };
      }
      return { delivered: true };
    },
  };
}
