'use client';

import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { InboxView } from '../../components/InboxView';

// Requires: GET /api/bottles
// Requires: interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
interface SessionPayload { authenticated: boolean; uid?: string; username?: string }
interface BottlesPayload { bottles: BottleRecord[] }

export default function ShorePage(): JSX.Element {
  const [bottles, setBottles] = useState<BottleRecord[]>([]);
  const [uid, setUid] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [sessionResponse, bottlesResponse] = await Promise.all([
          fetch('/api/session', { cache: 'no-store' }),
          fetch('/api/bottles', { cache: 'no-store' }),
        ]);
        if (!sessionResponse.ok || !bottlesResponse.ok) {
          if (active) setLoaded(true);
          return;
        }
        const session: SessionPayload = await sessionResponse.json() as SessionPayload;
        const payload: BottlesPayload = await bottlesResponse.json() as BottlesPayload;
        if (!active) return;
        setUid(session.uid ?? '');
        setBottles(Array.isArray(payload.bottles) ? payload.bottles : []);
        setLoaded(true);
      } catch {
        if (active) setLoaded(true);
      }
    })();
    return () => { active = false; };
  }, []);

  if (!loaded) return <main data-testid="shore-loading">Loading shore…</main>;
  return <InboxView bottles={bottles} uid={uid} />;
}
