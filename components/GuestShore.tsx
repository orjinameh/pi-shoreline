'use client';

import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { SignInButton } from './SignInButton';
import { ShoreIllustration } from './ShoreIllustration';
import { ShoreMotion } from './ShoreMotion';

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
      <header className="shore-header">
        <div className="brand">
          <img src="/logo.svg" alt="" width={38} height={38} />
          <span>Pi Shoreline</span>
        </div>
        <span className="sandbox-tag">Sandbox · Pi Browser</span>
      </header>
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
        <ShoreIllustration />
      </section>
      <div className="shore-dock">
        <div className="shore-actions">
          <p className="shore-stat" data-testid="public-bottle-count">
            Bottles on the shore: <strong>{count ?? '…'}</strong>
          </p>
          {!authenticated && <SignInButton />}
        </div>
        <ol className="shore-steps" aria-label="How a bottle returns">
          <li><span>01</span> Write to one Pioneer</li>
          <li><span>02</span> A verified human replies</li>
          <li><span>03</span> Your bottle comes back in ink</li>
        </ol>
      </div>
      <footer className="shore-footer">
        <span>Durable 1:1 replies, not a scroll.</span>
        <a href="/privacy">Privacy policy</a>
      </footer>
      <ShoreMotion />
    </main>
  );
}
