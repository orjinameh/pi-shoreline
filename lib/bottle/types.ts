export type BottleStatus = 'sent' | 'opened' | 'replied';

export interface BottleReply {
  text: string;
  authorUid: string;
  authorUsername: string;
  createdAt: string;
}

export interface BottleRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  status: BottleStatus;
  createdAt: string;
  openedAt: string | null;
  reply: BottleReply | null;
  replyBottleId: string | null;
  replyToId: string | null;
}

export interface NewBottleInput {
  senderUid: string;
  senderUsername: string;
  recipientUid: string;
  note: string;
  replyToId?: string | null;
}

export interface BottleState {
  status: BottleStatus;
  reply: BottleReply | null;
  replyBottleId: string | null;
  updatedAt: string;
}
