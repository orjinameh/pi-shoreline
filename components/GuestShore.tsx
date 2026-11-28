'use client';

import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { SignInButton } from './SignInButton';

// Requires: GET /api/session
interface SessionPayload {
  authenticated: boolean;
  publicBottleCount?: number;
}

export function GuestShore(): JSX.Element {
  const [count, setCount] = useState<number | null>(null);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch('/api/session', { cache: 'no-store' });
        if (!response.ok) return;
        const payload: SessionPayload = await response.json() as SessionPayload;
        if (!active) return;
        setAuthenticated(payload.authenticated);
        setCount(typeof payload.publicBottleCount === 'number' ? payload.publicBottleCount : 0);
      } catch {
        if (active) setCount(0);
      }
    })();
    return () => { active = false; };
  }, []);

  return (
    <main data-testid="guest-shore" aria-label="Pi Shoreline public shore">
      <section aria-label="Shoreline scene">
        <p aria-hidden="true">~ ~ ~</p>
        <h1>Pi Shoreline</h1>
        <p>Someone wrote it. It is still here.</p>
      </section>
      <p data-testid="public-bottle-count">Bottles on the shore: {count ?? '…'}</p>
      {!authenticated && <SignInButton />}
    </main>
  );
}
