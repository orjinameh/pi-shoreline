import { MongoClient, ObjectId, type Collection } from 'mongodb';
import type { BottleRepository } from './repository';
import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

type BottleDocument = Omit<BottleRecord, 'id'> & { _id: ObjectId };

export interface MongoBottleRepository extends BottleRepository {
  client: MongoClient;
}

function toRecord(document: BottleDocument | null): BottleRecord | null {
  if (document === null) return null;
  return {
    id: document._id.toHexString(),
    senderUid: document.senderUid,
    senderUsername: document.senderUsername,
    recipientUid: document.recipientUid,
    note: document.note,
    status: document.status,
    createdAt: document.createdAt,
    openedAt: document.openedAt,
    reply: document.reply,
    replyBottleId: document.replyBottleId,
    replyToId: document.replyToId,
  };
}

export async function createMongoRepository(uri: string): Promise<BottleRepository> {
  const client = new MongoClient(uri);
  await client.connect();
  const collection: Collection<BottleDocument> = client.db('pi-shoreline').collection<BottleDocument>('bottles');

  const repository: MongoBottleRepository = {
    client,

    async insert(input: NewBottleInput): Promise<BottleRecord> {
      const document: BottleDocument = {
        _id: new ObjectId(),
        senderUid: input.senderUid,
        senderUsername: input.senderUsername,
        recipientUid: input.recipientUid,
        note: input.note,
        status: 'sent',
        createdAt: new Date().toISOString(),
        openedAt: null,
        reply: null,
        replyBottleId: null,
        replyToId: input.replyToId ?? null,
      };
      await collection.insertOne(document);
      const inserted = toRecord(document);
      if (inserted === null) throw new Error('Bottle insert returned no record');
      return inserted;
    },

    async findById(id: string): Promise<BottleRecord | null> {
      if (!ObjectId.isValid(id)) return null;
      return toRecord(await collection.findOne({ _id: new ObjectId(id) }));
    },

    async listForUser(uid: string): Promise<BottleRecord[]> {
      const documents = await collection
        .find({ $or: [{ senderUid: uid }, { recipientUid: uid }] })
        .sort({ _id: -1 })
        .toArray();
      return documents
        .map((document) => toRecord(document))
        .filter((record): record is BottleRecord => record !== null);
    },

    async markOpened(id: string, at: string): Promise<BottleRecord | null> {
      if (!ObjectId.isValid(id)) return null;
      return toRecord(
        await collection.findOneAndUpdate(
          { _id: new ObjectId(id) },
          { $set: { status: 'opened', openedAt: at } },
          { returnDocument: 'after' },
        ),
      );
    },

    async attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null> {
      if (!ObjectId.isValid(id)) return null;
      return toRecord(
        await collection.findOneAndUpdate(
          { _id: new ObjectId(id) },
          { $set: { status: 'replied', reply, replyBottleId } },
          { returnDocument: 'after' },
        ),
      );
    },

    async findState(id: string): Promise<BottleState | null> {
      if (!ObjectId.isValid(id)) return null;
      const record = toRecord(await collection.findOne({ _id: new ObjectId(id) }));
      if (record === null) return null;
      return {
        status: record.status,
        reply: record.reply,
        replyBottleId: record.replyBottleId,
        updatedAt: record.reply?.createdAt ?? record.openedAt ?? record.createdAt,
      };
    },
  };
  return repository;
}

export async function closeMongoRepository(repository: BottleRepository): Promise<void> {
  if ('client' in repository) {
    await (repository as MongoBottleRepository).client.close();
  }
}
