'use client';

import type { JSX } from 'react';
import Link from 'next/link';

// Requires: interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }

interface InboxViewProps {
  bottles: BottleRecord[];
  uid: string;
}

function iconFor(status: BottleStatus): string {
  return status === 'sent' ? '⏳' : status === 'replied' ? '↩' : '✉';
}

function labelFor(bottle: BottleRecord, uid: string): string {
  if (bottle.status === 'sent') return 'Pending open';
  if (bottle.status === 'replied') return 'Replied';
  return bottle.recipientUid === uid ? 'Open bottle' : 'Opened';
}

function hrefFor(bottle: BottleRecord, uid: string): string {
  if (bottle.recipientUid === uid && bottle.status !== 'replied') return `/bottle/${bottle.id}`;
  return `/shore?replied=${bottle.id}`;
}

export function InboxView(props: InboxViewProps): JSX.Element {
  if (props.bottles.length === 0) {
    return (
      <main data-testid="inbox-empty">
        <h1>Your shore is quiet</h1>
        <p>No bottles yet. Send the first one.</p>
        <Link data-testid="first-bottle-cta" href="/compose">Send your first bottle</Link>
      </main>
    );
  }

  const newestId = [...props.bottles].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id ?? null;

  return (
    <main data-testid="inbox">
      <style>{`[data-testid="bottle-tile"]:focus{outline:3px solid #0b3d91;outline-offset:2px}[data-newest="true"]{box-shadow:0 0 0 3px #f2b632;background:#fff8e1}`}</style>
      <h1>Your shore</h1>
      <ul>
        {props.bottles.map((bottle) => (
          <li key={bottle.id}>
            <Link
              href={hrefFor(bottle, props.uid)}
              data-testid="bottle-tile"
              data-state={bottle.status}
              data-newest={bottle.id === newestId}
            >
              <span aria-hidden="true">{iconFor(bottle.status)}</span>
              <span data-testid="state-label">{labelFor(bottle, props.uid)}</span>
              {bottle.id === newestId && <span data-testid="newest-label">Newest</span>}
              <span>
                {bottle.senderUid === props.uid ? 'Your bottle' : `From ${bottle.senderUsername}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link data-testid="compose-cta" href="/compose">Compose another bottle</Link>
    </main>
  );
}
