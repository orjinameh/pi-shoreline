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
      <main className="surface empty-state" data-testid="inbox-empty">
        <h1>Your shore is quiet</h1>
        <p>No bottles yet. Send the first one.</p>
        <Link className="button-link" data-testid="first-bottle-cta" href="/compose">Send your first bottle</Link>
      </main>
    );
  }

  const newestId = [...props.bottles].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id ?? null;

  return (
    <main data-testid="inbox">
      <div className="page-head">
        <span className="eyebrow">Your verified shore</span>
        <h1>Your shore</h1>
        <p>Every bottle here is tied to a Pi identity, not a guess.</p>
      </div>
      <ul className="bottle-list">
        {props.bottles.map((bottle) => (
          <li key={bottle.id}>
            <Link
              className="bottle-tile"
              href={hrefFor(bottle, props.uid)}
              data-testid="bottle-tile"
              data-state={bottle.status}
              data-newest={bottle.id === newestId}
            >
              <span className="tile-icon" aria-hidden="true">{iconFor(bottle.status)}</span>
              <span className="tile-state" data-testid="state-label">{labelFor(bottle, props.uid)}</span>
              {bottle.id === newestId && <span className="newest" data-testid="newest-label">Newest</span>}
              <span className="tile-owner">
                {bottle.senderUid === props.uid ? 'Your bottle' : `From ${bottle.senderUsername}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="form-actions">
        <Link className="button-link secondary" data-testid="compose-cta" href="/compose">Compose another bottle</Link>
      </div>
    </main>
  );
}
