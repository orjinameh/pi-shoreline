import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

export interface BottleRepository {
  insert(input: NewBottleInput): Promise<BottleRecord>;
  findById(id: string): Promise<BottleRecord | null>;
  listForUser(uid: string): Promise<BottleRecord[]>;
  markOpened(id: string, at: string): Promise<BottleRecord | null>;
  attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>;
  findState(id: string): Promise<BottleState | null>;
}
