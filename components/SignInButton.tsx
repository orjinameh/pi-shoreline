'use client';

import type { JSX } from 'react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';

type PiAuthResult = { accessToken?: string };
interface PiSignInSdk {
  authenticate(
    scopes: readonly string[],
    callback: (auth: PiAuthResult | null, error: unknown) => void,
  ): void | Promise<PiAuthResult | null>;
}

interface WindowWithPi {
  Pi?: PiSignInSdk;
}

interface VerifyResponse {
  ok?: boolean;
}

export function SignInButton(): JSX.Element {
  const router = useRouter();
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Pi Browser injects the SDK before hydration, so keep that reference: a later
  // script load can replace window.Pi with a different SDK implementation.
  const [injectedSdk] = useState<PiSignInSdk | null>(() => {
    if (typeof window === 'undefined') return null;
    const sdk = (window as unknown as WindowWithPi).Pi;
    return sdk !== undefined && typeof sdk.authenticate === 'function' ? sdk : null;
  });

  async function handleSignIn(): Promise<void> {
    setError(null);
    const sdk = injectedSdk ?? (window as unknown as WindowWithPi).Pi;
    if (!sdk || typeof sdk.authenticate !== 'function') {
      setError('Open this app in Pi Browser to sign in.');
      return;
    }
    setLocking(true);
    try {
      const accessToken = await new Promise<string>((resolve, reject) => {
        const callback = (auth: PiAuthResult | null, authError: unknown): void => {
          if (authError) {
            reject(new Error('Pi sign-in was cancelled.'));
            return;
          }
          if (!auth?.accessToken) {
            reject(new Error('Pi did not return an access token.'));
            return;
          }
          resolve(auth.accessToken);
        };
        void sdk.authenticate(['username', 'in_app_notifications'], callback);
      });
      const response = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      if (!response.ok) throw new Error('Pi identity verification failed.');
      const verified: VerifyResponse = await response.json() as VerifyResponse;
      if (verified.ok === false) throw new Error('Pi identity verification failed.');
      router.push('/shore');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pi sign-in failed.');
      setLocking(false);
    }
  }

  return (
    <div>
      <motion.button
        type="button"
        data-testid="sign-in-button"
        data-state={locking ? 'locking' : 'idle'}
        onClick={() => void handleSignIn()}
        animate={{ scale: locking ? 0.94 : 1 }}
        transition={{ type: 'spring', stiffness: 180, damping: 18 }}
      >
        Sign in with Pi
      </motion.button>
      {error !== null && <p role="alert" data-testid="sign-in-error">{error}</p>}
    </div>
  );
}
