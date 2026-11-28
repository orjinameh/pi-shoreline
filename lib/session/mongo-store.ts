import { randomBytes } from 'node:crypto';
import { MongoClient, type Collection } from 'mongodb';
import type { PiIdentity } from '../pi/platform';
import type { SessionRecord, SessionStore } from './types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface MongoSessionStore extends SessionStore {
  client: MongoClient;
}

export async function createMongoSessionStore(uri: string): Promise<SessionStore> {
  const client = new MongoClient(uri);
  await client.connect();
  const collection: Collection<SessionRecord> = client.db('pi-shoreline').collection<SessionRecord>('sessions');

  const store: MongoSessionStore = {
    client,

    async create(identity: PiIdentity): Promise<SessionRecord> {
      const record: SessionRecord = {
        token: randomBytes(32).toString('hex'),
        uid: identity.uid,
        username: identity.username,
        expiresAt: new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
      };
      // insertOne adds _id to the object it receives; insert a copy so the
      // returned SessionRecord keeps only the four declared fields.
      await collection.insertOne({ ...record });
      return { ...record };
    },

    async get(token: string): Promise<SessionRecord | null> {
      const record = await collection.findOne({ token });
      if (record === null || Date.parse(record.expiresAt) <= Date.now()) return null;
      return {
        token: record.token,
        uid: record.uid,
        username: record.username,
        expiresAt: record.expiresAt,
      };
    },
  };
  return store;
}

export async function closeMongoSessionStore(store: SessionStore): Promise<void> {
  if ('client' in store) {
    await (store as MongoSessionStore).client.close();
  }
}
