'use client';

import type { JSX } from 'react';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type ShareDialogPi = { openShareDialog?: (title: string, message: string) => void };
interface SendResponse { id: string }

export function ComposeBottle(): JSX.Element {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [recipientUid, setRecipientUid] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const trimmedNote = note.trim();
    const trimmedUid = recipientUid.trim();
    if (trimmedNote.length < 1 || trimmedNote.length > 500) {
      setError('Note must be 1-500 characters.');
      return;
    }
    if (!/^P\d{8,}$/.test(trimmedUid)) {
      setError('Pi uid format: P followed by at least 8 digits.');
      return;
    }
    setBusy(true);
    try {
      // Requires: POST /api/bottles
      const response = await fetch('/api/bottles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: trimmedNote, recipientUid: trimmedUid }),
      });
      if (!response.ok) throw new Error('The bottle could not be sent.');
      const record: SendResponse = await response.json() as SendResponse;
      setPendingId(record.id);
      const pi = (window as unknown as { Pi?: ShareDialogPi }).Pi;
      pi?.openShareDialog?.('A bottle is on its way', `Open your bottle: /bottle/${record.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The bottle could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main data-testid="compose-page">
      <div className="page-head">
        <span className="eyebrow">Set one adrift</span>
        <h1>Compose a bottle</h1>
        <p>Only a verified Pioneer can open what you write.</p>
      </div>
      <section className="surface">
        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          <label htmlFor="compose-note">Note</label>
          <textarea
            id="compose-note"
            data-testid="compose-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            placeholder="Something worth keeping…"
            required
          />
          <label htmlFor="compose-recipient">Recipient Pi uid</label>
          <input
            id="compose-recipient"
            data-testid="compose-recipient"
            value={recipientUid}
            onChange={(event) => setRecipientUid(event.target.value)}
            aria-describedby="uid-hint"
            placeholder="P12345678"
            required
          />
          <p className="hint" id="uid-hint" data-testid="uid-hint">
            Format: P followed by at least 8 digits (Pi uid, not username).
          </p>
          <button type="submit" data-testid="send-bottle" disabled={busy}>
            Send bottle
          </button>
        </form>
        {error !== null && <p role="alert" data-testid="compose-error">{error}</p>}
        {pendingId !== null && (
          <section className="pending" data-testid="pending-tile" data-state="sent" aria-label="Sent bottle pending open">
            <span aria-hidden="true">⏳</span>
            <strong data-testid="state-label">Pending open</strong>
            <p>Your bottle is waiting to be opened.</p>
            <button type="button" data-testid="back-to-shore" onClick={() => router.push('/shore')}>
              Back to shore
            </button>
          </section>
        )}
      </section>
    </main>
  );
}
