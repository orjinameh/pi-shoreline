'use client';

import type { JSX } from 'react';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';

// Requires: POST /api/bottles/:id/open
// Requires: POST /api/bottles/:id/reply
type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface RecipientRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  note: string;
  status: BottleStatus;
  reply: BottleReply | null;
  replyBottleId: string | null;
}
type ErrorCode = 'forbidden' | 'not_found' | 'notify_failed' | 'conflict' | 'unknown';
type Phase = 'opening' | 'open' | 'replying' | 'done' | 'error';

function codeOf(value: unknown): ErrorCode {
  if (typeof value !== 'object' || value === null || !('code' in value)) return 'unknown';
  const code = (value as { code: unknown }).code;
  return code === 'forbidden' || code === 'not_found' || code === 'notify_failed' || code === 'conflict'
    ? code
    : 'unknown';
}

export function RecipientBottleView(props: { id: string }): JSX.Element {
  const [record, setRecord] = useState<RecipientRecord | null>(null);
  const [phase, setPhase] = useState<Phase>('opening');
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [replyText, setReplyText] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function openBottle(): Promise<void> {
    setPhase('opening');
    setErrorCode(null);
    try {
      const response = await fetch(`/api/bottles/${props.id}/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrorCode(codeOf(payload));
        setPhase('error');
        return;
      }
      setRecord(payload as RecipientRecord);
      setPhase('open');
    } catch {
      setErrorCode('unknown');
      setPhase('error');
    }
  }

  useEffect(() => {
    void openBottle();
  }, [props.id]);

  async function submitReply(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setMessage(null);
    const text = replyText.trim();
    if (text.length < 1 || text.length > 500) {
      setMessage('Reply must be 1-500 characters.');
      return;
    }
    setPhase('replying');
    try {
      const response = await fetch(`/api/bottles/${props.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrorCode(codeOf(payload));
        setPhase('error');
        return;
      }
      const envelope = payload as { original?: RecipientRecord; replyBottle?: { id?: string } };
      if (envelope.original === undefined) {
        throw new Error('Reply response is missing the original bottle.');
      }
      setRecord({
        ...envelope.original,
        status: 'replied',
        replyBottleId: envelope.replyBottle?.id ?? envelope.original.replyBottleId,
      });
      setPhase('done');
    } catch {
      setErrorCode('unknown');
      setPhase('error');
    }
  }

  async function retry(): Promise<void> {
    if (errorCode === 'notify_failed') {
      try {
        const response = await fetch(`/api/bottles/${props.id}/notify-retry`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!response.ok) return;
        setErrorCode(null);
        setPhase(record?.reply !== null && record?.reply !== undefined ? 'done' : 'open');
      } catch {
        return;
      }
      return;
    }
    await openBottle();
  }

  if (phase === 'error') {
    const label = errorCode === 'forbidden'
      ? 'You cannot open this bottle.'
      : errorCode === 'not_found'
        ? 'This bottle was not found.'
        : 'Notification delivery failed.';
    return (
      <main className="surface recipient" data-testid="recipient-error" data-code={errorCode ?? 'unknown'}>
        <h1>Bottle unavailable</h1>
        <p role="alert" data-testid="error-label">⛔ {label}</p>
        <button type="button" data-testid="notify-retry" onClick={() => void retry()}>
          Retry: {label}
        </button>
      </main>
    );
  }

  if (phase === 'opening' || record === null) {
    return (
      <main className="surface recipient" data-testid="bottle-opening">
        <span className="cork" data-testid="cork" aria-hidden="true">▣ Cork</span>
        <p>Opening bottle…</p>
      </main>
    );
  }

  return (
    <main className="surface recipient" data-testid="recipient-bottle" data-state={phase === 'done' ? 'replied' : 'opened'}>
      <div className="page-head">
        <span className="eyebrow">Opened by a verified Pioneer</span>
        <h1>A bottle for you</h1>
      </div>
      <motion.span
        className="cork"
        data-testid="cork"
        aria-hidden="true"
        initial={{ y: 0, rotate: 0 }}
        animate={{ y: -18, rotate: -12 }}
        transition={{ type: 'spring', stiffness: 180, damping: 18 }}
      >
        ▣ Cork
      </motion.span>
      <blockquote className="note-card" data-testid="original-note">{record.note}</blockquote>
      {phase === 'done' && record.reply !== null ? (
        <section className="two-sided" data-testid="two-sided-record">
          <p data-testid="reply-text">{record.reply.text}</p>
          <p>Verified reply from {record.reply.authorUsername}</p>
          <div className="actions">
            {record.replyBottleId !== null && (
              <Link className="button-link" data-testid="new-bottle-link" href={`/bottle/${record.replyBottleId}`}>
                See the new bottle
              </Link>
            )}
            <Link className="button-link secondary" data-testid="return-to-shore" href="/shore">Return to shore</Link>
          </div>
        </section>
      ) : (
        <form className="form-grid" onSubmit={(event) => void submitReply(event)}>
          <label htmlFor="reply-text">Your reply</label>
          <textarea
            id="reply-text"
            data-testid="reply-input"
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            maxLength={500}
            placeholder="Write back so it comes full circle…"
            required
          />
          <button type="submit" data-testid="reply-submit" disabled={phase === 'replying'}>
            Reply
          </button>
          {message !== null && <p role="alert">{message}</p>}
        </form>
      )}
    </main>
  );
}
