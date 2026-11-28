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
    <main className="shore" data-testid="guest-shore" aria-label="Pi Shoreline public shore">
      <div className="shore-hero">
        <span className="eyebrow">A reply that outlives the scroll</span>
        <h1>Pi Shoreline</h1>
        <p className="shore-lede">Someone wrote it. It is still here.</p>
        <p className="shore-lede">
          A note travels to one verified Pioneer. When a real human replies, the bottle springs
          back with wet-ink writing — proof that it landed.
        </p>
      </div>
      <section className="shore-scene" aria-label="Shoreline scene">
        <p className="shore-wave one" aria-hidden="true" />
        <p className="shore-wave two" aria-hidden="true" />
        <p className="shore-wave three" aria-hidden="true" />
        <div className="shore-bottle" aria-hidden="true" />
      </section>
      <div className="shore-actions">
        <p className="shore-stat" data-testid="public-bottle-count">
          Bottles on the shore: <strong>{count ?? '…'}</strong>
        </p>
        {!authenticated && <SignInButton />}
      </div>
    </main>
  );
}
