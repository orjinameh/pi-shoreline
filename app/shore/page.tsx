'use client';

import type { JSX } from 'react';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { InboxView } from '../../components/InboxView';
import { ReplyBottle } from '../../components/ReplyBottle';

// Requires: GET /api/bottles/:id/state
// Requires: interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }
interface SessionPayload { authenticated: boolean; uid?: string; username?: string }
interface BottlesPayload { bottles: BottleRecord[] }
interface LiveReply { status: BottleStatus; reply: BottleReply | null }

function ShoreWithParams(): JSX.Element {
  const searchParams = useSearchParams();
  const repliedId = searchParams.get('replied');
  const [bottles, setBottles] = useState<BottleRecord[]>([]);
  const [uid, setUid] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [liveReply, setLiveReply] = useState<LiveReply | null>(null);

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

  useEffect(() => {
    if (repliedId === null || repliedId === '') return;
    let active = true;
    let timer = 0;
    const poll = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/bottles/${repliedId}/state`, { cache: 'no-store' });
        if (!response.ok) return;
        const state: BottleState = await response.json() as BottleState;
        if (!active) return;
        if (state.status === 'replied') {
          setLiveReply({ status: state.status, reply: state.reply });
          window.clearInterval(timer);
        }
      } catch {
        return;
      }
    };
    timer = window.setInterval(() => { void poll(); }, 150);
    void poll();
    return () => { active = false; window.clearInterval(timer); };
  }, [repliedId]);

  const original = repliedId === null ? undefined : bottles.find((bottle) => bottle.id === repliedId);
  const showMoneyShot = liveReply !== null && repliedId !== null;

  return (
    <main>
      <div className="page-head">
        <span className="eyebrow">Sandbox shore</span>
        <h1>Pi Shoreline</h1>
        <p>Wait for a reply and watch the bottle come back.</p>
      </div>
      {showMoneyShot && repliedId !== null && (
        <ReplyBottle
          id={repliedId}
          status={liveReply.status}
          note={original?.note ?? ''}
          reply={liveReply.reply}
          autoPlay={true}
        />
      )}
      {loaded && <InboxView bottles={bottles} uid={uid} />}
    </main>
  );
}

export default function ShorePage(): JSX.Element {
  return (
    <Suspense fallback={<main data-testid="shore-loading">Loading shore…</main>}>
      <ShoreWithParams />
    </Suspense>
  );
}
