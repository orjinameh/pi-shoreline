import type { BottleRepository } from './repository';
import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

export function createMockRepository(seed: BottleRecord[]): BottleRepository {
  const records: BottleRecord[] = seed.map((bottle) => ({
    ...bottle,
    reply: bottle.reply === null ? null : { ...bottle.reply },
  }));
  let counter = seed.length + 1;
  const nextId = (): string => `mock-bottle-${counter++}`;
  const copy = (record: BottleRecord): BottleRecord => ({
    ...record,
    reply: record.reply === null ? null : { ...record.reply },
  });

  return {
    async insert(input: NewBottleInput): Promise<BottleRecord> {
      const record: BottleRecord = {
        id: nextId(),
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
      records.push(record);
      return copy(record);
    },

    async findById(id: string): Promise<BottleRecord | null> {
      const found = records.find((record) => record.id === id);
      return found === undefined ? null : copy(found);
    },

    async listForUser(uid: string): Promise<BottleRecord[]> {
      return records
        .filter((record) => record.senderUid === uid || record.recipientUid === uid)
        .map((record) => copy(record));
    },

    async markOpened(id: string, at: string): Promise<BottleRecord | null> {
      const found = records.find((record) => record.id === id);
      if (found === undefined) return null;
      found.status = 'opened';
      found.openedAt = at;
      return copy(found);
    },

    async attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null> {
      const found = records.find((record) => record.id === id);
      if (found === undefined) return null;
      found.status = 'replied';
      found.reply = { ...reply };
      found.replyBottleId = replyBottleId;
      return copy(found);
    },

    async findState(id: string): Promise<BottleState | null> {
      const found = records.find((record) => record.id === id);
      if (found === undefined) return null;
      return {
        status: found.status,
        reply: found.reply === null ? null : { ...found.reply },
        replyBottleId: found.replyBottleId,
        updatedAt: found.reply?.createdAt ?? found.openedAt ?? found.createdAt,
      };
    },
  };
}
