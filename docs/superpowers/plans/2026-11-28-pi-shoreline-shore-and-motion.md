# Shore and Motion Implementation Plan

**Goal:** Deliver the Pi Shoreline guest shore, compose/pending/inbox views, recipient open-and-reply flow, the identity-driven wet-ink bottle return money shot, its reduced-motion/keyboard fallback, and offline motion-performance proof.

**Architecture:** Client components in `app/` and `components/` consume only the canonical HTTP contracts from the spec; `/shore?replied=<id>` polls bottle state every 150 ms and hands a verified reply record to a framer-motion + SVG tile. Playwright routes and `tests/fixtures/bottles.json` drive every state offline, so AC-D1…AC-D5 are asserted by DOM/`data-state` checks and never by screenshots.

**Tech Stack:** Node ≥ 20, TypeScript strict/ESM, Next.js ^15.1 App Router, React ^19, framer-motion ^11.15, Playwright ^1.49, Vitest ^2.1.

**Source spec:** docs/superpowers/specs/2026-11-28-pi-shoreline-design.md

**Cross-plan note:** foundation provides `tests/fixtures/bottles.json`, `function PiSdkLoader(): JSX.Element` and `interface BottleRecord {...}`; domain-and-api provides the route tokens named in `Requires:`. Every `Requires:` string below is pasted verbatim into the step code that consumes it. Every task declares exactly one gate and is committed by the kernel with the message shown.

---

### Task 3.1: Guest shore and Pi sign-in

**Files:**
- Create: `components/GuestShore.tsx`
- Create: `components/SignInButton.tsx`
- Create: `tests/e2e/guest-shore.spec.ts`
- Modify: `app/page.tsx`

**Depends on:** Task 1.2, Task 2.2
**Effort:** medium
**Model tier:** standard
**Provides:** `function GuestShore(): JSX.Element`, `function SignInButton(): JSX.Element`
**Requires:** `GET /api/session`, `function PiSdkLoader(): JSX.Element`

- [ ] **Step 1: Write the failing E2E test**

      ```ts
      import { test, expect, type Page } from '@playwright/test';

      const PRIVATE_STRINGS = ['PRIVATE-NOTE-3.1', 'private-uid-3.1', 'private.username.3.1'];

      async function stubApis(page: Page): Promise<void> {
        // Requires: GET /api/session
        await page.route('**/api/session', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ authenticated: false, publicBottleCount: 12 }),
          }),
        );
        await page.route('**/api/auth/verify', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, uid: 'u-sender', username: 'sender.pi' }),
          }),
        );
        await page.addInitScript(() => {
          const host = window as unknown as {
            Pi: {
              authenticate: (scopes: string[], callback: (auth: unknown, error: unknown) => void) => void;
              openShareDialog: (title: string, message: string) => void;
            };
          };
          host.Pi = {
            authenticate: (scopes, callback) => {
              void scopes;
              callback({ accessToken: 'mock-token-3.1' }, null);
            },
            openShareDialog: () => undefined,
          };
        });
      }

      test.beforeEach(async ({ page }) => {
        await stubApis(page);
      });

      test('guest shore renders only public scene and count before auth', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByTestId('guest-shore')).toBeVisible();
        await expect(page.getByTestId('public-bottle-count')).toContainText('12');
        await expect(page.getByTestId('sign-in-button')).toBeVisible();
        const body = (await page.locator('body').innerText()).toLowerCase();
        for (const secret of PRIVATE_STRINGS) {
          expect(body).not.toContain(secret.toLowerCase());
        }
        expect(await page.locator('[data-testid="note-text"]').count()).toBe(0);
        expect(await page.locator('[data-testid="uid"]').count()).toBe(0);
        expect(await page.locator('[data-testid="username"]').count()).toBe(0);
      });

      test('keyboard Pi sign-in verifies the access token and locks to /shore', async ({ page }) => {
        const verified = page.waitForRequest(
          (request) => request.url().includes('/api/auth/verify') && request.method() === 'POST',
        );
        await page.goto('/');
        await page.getByTestId('sign-in-button').focus();
        await expect(page.getByTestId('sign-in-button')).toBeFocused();
        await page.keyboard.press('Enter');
        const request = await verified;
        const body = request.postDataJSON() as { accessToken?: string };
        expect(body.accessToken).toBe('mock-token-3.1');
        await expect(page).toHaveURL(/\/shore$/);
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/guest-shore.spec.ts`
      Expected: FAIL — `getByTestId("guest-shore")` is not found.

- [ ] **Step 3: Implement the typed Pi sign-in button**

      ```tsx
      'use client';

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

      declare global {
        interface Window {
          Pi?: PiSignInSdk;
        }
      }

      interface VerifyResponse {
        ok?: boolean;
      }

      export function SignInButton(): JSX.Element {
        const router = useRouter();
        const [locking, setLocking] = useState(false);
        const [error, setError] = useState<string | null>(null);

        async function handleSignIn(): Promise<void> {
          setError(null);
          const sdk = window.Pi;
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
      ```

- [ ] **Step 4: Implement the public guest shore**

      ```tsx
      'use client';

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
      ```

- [ ] **Step 5: Mount the SDK loader and public shore on `/`**

      ```tsx
      // Requires: function PiSdkLoader(): JSX.Element (foundation Task 1.2)
      import { PiSdkLoader } from '../components/PiSdkLoader';
      import { GuestShore } from '../components/GuestShore';

      export default function HomePage(): JSX.Element {
        return (
          <>
            <PiSdkLoader />
            <GuestShore />
          </>
        );
      }
      ```

- [ ] **Step 6: Gate**

      Run: `npx playwright test tests/e2e/guest-shore.spec.ts`
      Expected: PASS

- [ ] **Step 7: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `feat(ui): add guest shore and Pi sign-in`

---

### Task 3.2: Compose, sent-pending state and inbox views

**Files:**
- Create: `app/compose/page.tsx`
- Create: `app/shore/page.tsx`
- Create: `components/ComposeBottle.tsx`
- Create: `components/InboxView.tsx`
- Create: `tests/e2e/compose-inbox.spec.ts`

**Depends on:** Task 1.3, Task 2.3, Task 3.1
**Effort:** medium
**Model tier:** standard
**Provides:** `function ComposeBottle(): JSX.Element`, `function InboxView(props: { bottles: BottleRecord[]; uid: string }): JSX.Element`
**Requires:** `POST /api/bottles`, `GET /api/bottles`, `interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }`

- [ ] **Step 1: Write the failing E2E test**

      ```ts
      import { test, expect, type Page } from '@playwright/test';

      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }

      interface ApiState {
        bottles: BottleRecord[];
      }

      async function stubApis(page: Page, state: ApiState): Promise<void> {
        // Requires: GET /api/session
        await page.route('**/api/session', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ authenticated: true, uid: 'u-sender', username: 'sender.pi' }),
          }),
        );
        // Requires: GET /api/bottles
        await page.route('**/api/bottles', async (route) => {
          const method = route.request().method();
          if (method === 'GET') {
            await route.fulfill({ status: 200, json: { bottles: state.bottles } });
            return;
          }
          // Requires: POST /api/bottles
          if (method === 'POST') {
            const body = route.request().postDataJSON() as { note: string; recipientUid: string };
            const record: BottleRecord = {
              id: `bottle-${state.bottles.length + 1}`,
              senderUid: 'u-sender',
              senderUsername: 'sender.pi',
              recipientUid: body.recipientUid,
              note: body.note,
              status: 'sent',
              createdAt: new Date().toISOString(),
              openedAt: null,
              reply: null,
              replyBottleId: null,
              replyToId: null,
            };
            state.bottles.push(record);
            await route.fulfill({ status: 201, json: record });
            return;
          }
          await route.fallback();
        });
      }

      test('empty inbox exposes an explicit first-bottle CTA', async ({ page }) => {
        await stubApis(page, { bottles: [] });
        await page.goto('/shore');
        await expect(page.getByTestId('inbox-empty')).toBeVisible();
        await expect(page.getByTestId('first-bottle-cta')).toHaveText('Send your first bottle');
        await expect(page.getByTestId('first-bottle-cta')).toHaveAttribute('href', '/compose');
      });

      test('compose reaches a pending tile with a text state label', async ({ page }) => {
        await stubApis(page, { bottles: [] });
        await page.goto('/compose');
        await expect(page.getByTestId('uid-hint')).toBeVisible();
        await page.getByTestId('compose-note').fill('A quiet joke for the shore');
        await page.getByTestId('compose-recipient').fill('P12345678');
        await page.getByTestId('send-bottle').click();
        await expect(page.getByTestId('pending-tile')).toHaveAttribute('data-state', 'sent');
        await expect(page.getByTestId('state-label')).toContainText('Pending open');
        await page.getByTestId('back-to-shore').click();
        await expect(page.getByTestId('bottle-tile')).toHaveAttribute('data-state', 'sent');
        await expect(page.getByTestId('bottle-tile')).toContainText('Pending open');
        await expect(page.getByTestId('newest-label')).toContainText('Newest');
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/compose-inbox.spec.ts`
      Expected: FAIL — `getByTestId("inbox-empty")` is not found.

- [ ] **Step 3: Implement compose with validation and pending state**

      ```tsx
      'use client';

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
            <h1>Compose a bottle</h1>
            <form onSubmit={(event) => void submit(event)}>
              <label htmlFor="compose-note">Note</label>
              <textarea
                id="compose-note"
                data-testid="compose-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                required
              />
              <label htmlFor="compose-recipient">Recipient Pi uid</label>
              <input
                id="compose-recipient"
                data-testid="compose-recipient"
                value={recipientUid}
                onChange={(event) => setRecipientUid(event.target.value)}
                aria-describedby="uid-hint"
                required
              />
              <p id="uid-hint" data-testid="uid-hint">
                Format: P followed by at least 8 digits (Pi uid, not username).
              </p>
              <button type="submit" data-testid="send-bottle" disabled={busy}>
                Send bottle
              </button>
            </form>
            {error !== null && <p role="alert" data-testid="compose-error">{error}</p>}
            {pendingId !== null && (
              <section data-testid="pending-tile" data-state="sent" aria-label="Sent bottle pending open">
                <span aria-hidden="true">⏳</span>
                <span data-testid="state-label">Pending open</span>
                <p>Your bottle is waiting to be opened.</p>
                <button type="button" data-testid="back-to-shore" onClick={() => router.push('/shore')}>
                  Back to shore
                </button>
              </section>
            )}
          </main>
        );
      }
      ```

- [ ] **Step 4: Implement inbox states with icon + text labels**

      ```tsx
      'use client';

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
      ```

- [ ] **Step 5: Add the compose route**

      ```tsx
      import { ComposeBottle } from '../../components/ComposeBottle';

      export default function ComposePage(): JSX.Element {
        return <ComposeBottle />;
      }
      ```

- [ ] **Step 6: Add the shore route that feeds the inbox**

      ```tsx
      'use client';

      import { useEffect, useState } from 'react';
      import { InboxView } from '../components/InboxView';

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
      ```

- [ ] **Step 7: Gate**

      Run: `npx playwright test tests/e2e/compose-inbox.spec.ts`
      Expected: PASS

- [ ] **Step 8: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `feat(ui): add compose, pending and inbox states`

---

### Task 3.3: Recipient open and reply view

**Files:**
- Create: `app/bottle/[id]/page.tsx`
- Create: `components/RecipientBottleView.tsx`
- Create: `tests/e2e/open-reply.spec.ts`

**Depends on:** Task 1.3, Task 2.3, Task 2.4, Task 3.2
**Effort:** high
**Model tier:** standard
**Provides:** `function RecipientBottleView(props: { id: string }): JSX.Element`
**Requires:** `POST /api/bottles/:id/open`, `POST /api/bottles/:id/reply`

- [ ] **Step 1: Write the failing E2E test**

      ```ts
      import { test, expect, type Page } from '@playwright/test';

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
        recipientUid: string;
        createdAt: string;
        openedAt: string | null;
      }

      const original: RecipientRecord = {
        id: 'bottle-1',
        senderUid: 'u-sender',
        senderUsername: 'sender.pi',
        recipientUid: 'u-recipient',
        note: 'PRIVATE-NOTE-3.3',
        status: 'sent',
        createdAt: new Date().toISOString(),
        openedAt: null,
        reply: null,
        replyBottleId: null,
      };

      async function stubApis(page: Page): Promise<void> {
        await page.route('**/api/session', (route) =>
          route.fulfill({
            status: 200,
            json: { authenticated: true, uid: 'u-recipient', username: 'recipient.pi' },
          }),
        );
        // Requires: POST /api/bottles/:id/open
        await page.route('**/api/bottles/*/open', (route) =>
          route.fulfill({ status: 200, json: { ...original, status: 'opened', openedAt: new Date().toISOString() } }),
        );
        // Requires: POST /api/bottles/:id/reply
        await page.route('**/api/bottles/*/reply', (route) => {
          const body = route.request().postDataJSON() as { text: string };
          const replied: RecipientRecord = {
            ...original,
            status: 'replied',
            reply: {
              text: body.text,
              authorUid: 'u-recipient',
              authorUsername: 'recipient.pi',
              createdAt: new Date().toISOString(),
            },
            replyBottleId: 'bottle-2',
          };
          const replyBottle: RecipientRecord = {
            ...original,
            id: 'bottle-2',
            senderUid: 'u-recipient',
            senderUsername: 'recipient.pi',
            recipientUid: 'u-sender',
            note: body.text,
            status: 'sent',
            openedAt: null,
            reply: null,
            replyBottleId: null,
          };
          return route.fulfill({ status: 200, json: { original: replied, replyBottle, notify: { delivered: true } } });
        });
        await page.route('**/api/bottles', (route) =>
          route.fulfill({
            status: 200,
            json: {
              bottles: [
                {
                  ...original,
                  status: 'replied',
                  reply: {
                    text: 'It landed.',
                    authorUid: 'u-recipient',
                    authorUsername: 'recipient.pi',
                    createdAt: new Date().toISOString(),
                  },
                  replyBottleId: 'bottle-2',
                },
              ],
            },
          }),
        );
      }

      test('deep link opens, replies, and the new bottle becomes visible', async ({ page }) => {
        await stubApis(page);
        await page.goto('/bottle/bottle-1');
        await expect(page.getByTestId('cork')).toBeVisible();
        await expect(page.getByTestId('original-note')).toContainText(original.note);
        await page.getByTestId('reply-input').fill('It landed.');
        await page.getByTestId('reply-submit').click();
        await expect(page.getByTestId('two-sided-record')).toBeVisible();
        await expect(page.getByTestId('reply-text')).toContainText('It landed.');
        await expect(page.getByTestId('new-bottle-link')).toHaveAttribute('href', '/bottle/bottle-2');
        await page.getByTestId('return-to-shore').click();
        await expect(page.getByTestId('bottle-tile')).toHaveAttribute('data-state', 'replied');
      });

      test('forbidden open renders a retryable inline control', async ({ page }) => {
        await stubApis(page);
        await page.unroute('**/api/bottles/*/open');
        const retries: string[] = [];
        await page.route('**/api/bottles/*/open', (route) => {
          retries.push(route.request().url());
          return route.fulfill({ status: 403, json: { error: 'Not your bottle', code: 'forbidden' } });
        });
        await page.goto('/bottle/bottle-1');
        await expect(page.getByTestId('recipient-error')).toHaveAttribute('data-code', 'forbidden');
        await expect(page.getByTestId('notify-retry')).toBeVisible();
        await page.getByTestId('notify-retry').click();
        expect(retries.length).toBeGreaterThanOrEqual(2);
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/open-reply.spec.ts`
      Expected: FAIL — `getByTestId("cork")` is not found.

- [ ] **Step 3: Implement the recipient view with cork pop and retryable errors**

      ```tsx
      'use client';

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
            <main data-testid="recipient-error" data-code={errorCode ?? 'unknown'}>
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
            <main data-testid="bottle-opening">
              <span data-testid="cork" aria-hidden="true">▣ Cork</span>
              <p>Opening bottle…</p>
            </main>
          );
        }

        return (
          <main data-testid="recipient-bottle" data-state={phase === 'done' ? 'replied' : 'opened'}>
            <motion.span
              data-testid="cork"
              aria-hidden="true"
              initial={{ y: 0, rotate: 0 }}
              animate={{ y: -18, rotate: -12 }}
              transition={{ type: 'spring', stiffness: 180, damping: 18 }}
            >
              ▣ Cork
            </motion.span>
            <h1>A bottle for you</h1>
            <blockquote data-testid="original-note">{record.note}</blockquote>
            {phase === 'done' && record.reply !== null ? (
              <section data-testid="two-sided-record">
                <p data-testid="reply-text">{record.reply.text}</p>
                <p>Verified reply from {record.reply.authorUsername}</p>
                {record.replyBottleId !== null && (
                  <Link data-testid="new-bottle-link" href={`/bottle/${record.replyBottleId}`}>
                    See the new bottle
                  </Link>
                )}
                <Link data-testid="return-to-shore" href="/shore">Return to shore</Link>
              </section>
            ) : (
              <form onSubmit={(event) => void submitReply(event)}>
                <label htmlFor="reply-text">Your reply</label>
                <textarea
                  id="reply-text"
                  data-testid="reply-input"
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  maxLength={500}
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
      ```

- [ ] **Step 4: Add the deep-link route**

      ```tsx
      import { RecipientBottleView } from '../../../components/RecipientBottleView';

      export default async function BottlePage({
        params,
      }: {
        params: Promise<{ id: string }>;
      }): Promise<JSX.Element> {
        const { id } = await params;
        return <RecipientBottleView id={id} />;
      }
      ```

- [ ] **Step 5: Gate**

      Run: `npx playwright test tests/e2e/open-reply.spec.ts`
      Expected: PASS

- [ ] **Step 6: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `feat(ui): add recipient open and verified reply flow`

---

### Task 3.4: Signature money shot: spring return with SVG wet-ink unfurl

**Files:**
- Create: `components/ReplyBottle.tsx`
- Create: `lib/motion/constants.ts`
- Create: `tests/e2e/money-shot.spec.ts`
- Modify: `app/shore/page.tsx`

**Depends on:** Task 1.3, Task 2.5, Task 3.3
**Effort:** xhigh
**Model tier:** top
**Provides:** `function ReplyBottle(props: ReplyBottleProps): JSX.Element`, `const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }`
**Requires:** `tests/fixtures/bottles.json`, `interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }`, `GET /api/bottles/:id/state`

- [ ] **Step 1: Write the failing money-shot E2E test against the seeded fixture**

      ```ts
      import { test, expect, type Page } from '@playwright/test';
      import { readFile } from 'node:fs/promises';
      import { join } from 'node:path';

      // Requires: tests/fixtures/bottles.json
      // Requires: interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
      interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }

      function recordsOf(value: unknown): BottleRecord[] {
        if (Array.isArray(value)) return value as BottleRecord[];
        if (typeof value === 'object' && value !== null && 'bottles' in value) {
          const bottles = (value as { bottles: unknown }).bottles;
          if (Array.isArray(bottles)) return bottles as BottleRecord[];
        }
        return [];
      }

      async function fixtureBottle(): Promise<BottleRecord> {
        const raw = await readFile(join(process.cwd(), 'tests/fixtures/bottles.json'), 'utf8');
        const records = recordsOf(JSON.parse(raw) as unknown);
        const record = records.find((item) => item.status === 'replied' && item.reply !== null);
        expect(record, 'fixture must seed a replied bottle').toBeDefined();
        if (record === undefined || record.reply === null) {
          throw new Error('Seeded fixture has no replied bottle with a verified reply');
        }
        return record;
      }

      async function stubApis(page: Page, record: BottleRecord, state: { value: BottleState }): Promise<void> {
        await page.route('**/api/session', (route) =>
          route.fulfill({
            status: 200,
            json: { authenticated: true, uid: record.senderUid, username: record.senderUsername },
          }),
        );
        await page.route('**/api/bottles', (route) =>
          route.fulfill({ status: 200, json: { bottles: [record] } }),
        );
        // Requires: GET /api/bottles/:id/state
        await page.route('**/api/bottles/*/state', (route) =>
          route.fulfill({ status: 200, json: state.value }),
        );
      }

      test('real replied state starts the 1200ms ink return and ends in a verified record', async ({ page }) => {
        const record = await fixtureBottle();
        const state: { value: BottleState } = {
          value: { status: 'sent', reply: null, replyBottleId: null, updatedAt: new Date().toISOString() },
        };
        await stubApis(page, record, state);
        await page.goto(`/shore?replied=${record.id}`);

        await page.waitForTimeout(250);
        if (record.reply === null) throw new Error('Fixture reply is required');
        state.value = {
          status: 'replied',
          reply: record.reply,
          replyBottleId: record.replyBottleId,
          updatedAt: new Date().toISOString(),
        };
        const triggerAt = Date.now();

        await expect(page.getByTestId('reply-bottle')).toHaveAttribute('data-state', 'replied', { timeout: 1200 });
        expect(Date.now() - triggerAt).toBeLessThanOrEqual(1200);
        await expect(page.getByTestId('cork')).toBeVisible();
        await expect(page.getByTestId('wet-ink')).toBeVisible();
        await expect(page.getByTestId('verified-username')).toContainText(record.reply.authorUsername);
        await expect(page.getByTestId('reply-text')).toContainText(record.reply.text);
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/money-shot.spec.ts`
      Expected: FAIL — `getByTestId("reply-bottle")` is not found.

- [ ] **Step 3: Pin the motion contract constants**

      ```ts
      // Provides: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
      export const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 } = {
        durationMs: 1200,
        spring: { type: 'spring', stiffness: 180, damping: 18 },
        inkEase: [0.22, 1, 0.36, 1],
        reducedMs: 200,
      };
      ```

- [ ] **Step 4: Implement the signature tile: tilt → cork lift → wet ink → spring landing**

      ```tsx
      'use client';

      import Link from 'next/link';
      import { motion } from 'framer-motion';
      import { MOTION } from '../lib/motion/constants';

      // Requires: interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }

      // Provides: function ReplyBottle(props: ReplyBottleProps): JSX.Element
      export function ReplyBottle(props: ReplyBottleProps): JSX.Element {
        const state: BottleStatus = props.status;
        const verifiedReply: BottleReply | null = props.reply;
        const shouldAnimate = state === 'replied' && verifiedReply !== null && props.autoPlay !== false;

        return (
          <section aria-label="Replied bottle shelf">
            <style>{`
              [data-testid="reply-bottle"]:focus-visible{outline:3px solid #0b3d91;outline-offset:2px}
              @keyframes shoreline-wet-ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
              [data-motion="full"] [data-testid="wet-ink"]{stroke-dasharray:1;stroke-dashoffset:1;animation:shoreline-wet-ink 480ms cubic-bezier(0.22,1,0.36,1) 420ms forwards}
            `}</style>
            <motion.button
              type="button"
              data-testid="reply-bottle"
              data-state={state}
              data-motion={shouldAnimate ? 'full' : 'idle'}
              data-duration-ms={MOTION.durationMs}
              aria-label={`Bottle ${state}`}
              initial={shouldAnimate ? { rotate: -14, y: 16, opacity: 0.6 } : false}
              animate={{ rotate: 0, y: 0, opacity: 1 }}
              transition={shouldAnimate ? { ...MOTION.spring, delay: 0.9 } : { duration: 0 }}
            >
              <motion.span
                data-testid="cork"
                aria-hidden="true"
                initial={shouldAnimate ? { y: 0, rotate: 0 } : false}
                animate={shouldAnimate ? { y: -24, rotate: -14 } : { y: 0, rotate: 0 }}
                transition={shouldAnimate ? { duration: 0.18, delay: 0.24, ease: MOTION.inkEase } : { duration: 0 }}
              >
                ▣ Cork
              </motion.span>
              <svg viewBox="0 0 120 60" width="120" height="60" aria-hidden="true">
                <path d="M60 8 C 40 20, 30 40, 18 52" fill="none" stroke="#3b2314" strokeWidth="2" />
                <motion.path
                  data-testid="wet-ink"
                  d="M60 8 C 40 20, 30 40, 18 52"
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth="3"
                  initial={shouldAnimate ? { pathLength: 0 } : false}
                  animate={{ pathLength: 1 }}
                  transition={shouldAnimate ? { duration: 0.48, delay: 0.42, ease: MOTION.inkEase } : { duration: 0 }}
                />
              </svg>
              <span data-testid="state-label">↩ Replied — verified reply</span>
              <blockquote data-testid="original-note">{props.note}</blockquote>
              {verifiedReply !== null && (
                <div data-testid="verified-reply">
                  <p data-testid="reply-text">{verifiedReply.text}</p>
                  <p data-testid="verified-username">Verified Pi username: {verifiedReply.authorUsername}</p>
                </div>
              )}
            </motion.button>
            {props.href !== undefined && (
              <Link data-testid="reply-bottle-href" href={props.href}>Open the new bottle</Link>
            )}
          </section>
        );
      }
      ```

- [ ] **Step 5: Poll real persisted state on `/shore?replied=<id>` before playing the motion**

      ```tsx
      'use client';

      import { Suspense, useEffect, useState } from 'react';
      import { useSearchParams } from 'next/navigation';
      import { InboxView } from '../components/InboxView';
      import { ReplyBottle } from '../components/ReplyBottle';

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
            <h1>Pi Shoreline</h1>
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
      ```

- [ ] **Step 6: Gate**

      Run: `npx playwright test tests/e2e/money-shot.spec.ts`
      Expected: PASS

- [ ] **Step 7: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `feat(motion): add identity-driven bottle return with wet-ink unfurl`

---

### Task 3.5: Reduced motion, focus path and non-colour states

**Files:**
- Create: `components/ReducedMotionFallback.tsx`
- Create: `tests/e2e/accessibility.spec.ts`
- Modify: `components/ReplyBottle.tsx`

**Depends on:** Task 3.4
**Effort:** high
**Model tier:** standard
**Provides:** `function ReducedMotionFallback(props: ReplyBottleProps): JSX.Element`
**Requires:** `function ReplyBottle(props: ReplyBottleProps): JSX.Element`, `const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }`

- [ ] **Step 1: Write the failing accessibility E2E test**

      ```ts
      import { test, expect, type Page } from '@playwright/test';
      import { readFile } from 'node:fs/promises';
      import { join } from 'node:path';

      test.use({ reducedMotion: 'reduce' });

      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }
      interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }

      function recordsOf(value: unknown): BottleRecord[] {
        if (Array.isArray(value)) return value as BottleRecord[];
        if (typeof value === 'object' && value !== null && 'bottles' in value) {
          const bottles = (value as { bottles: unknown }).bottles;
          if (Array.isArray(bottles)) return bottles as BottleRecord[];
        }
        return [];
      }

      async function fixtureBottle(): Promise<BottleRecord> {
        const raw = await readFile(join(process.cwd(), 'tests/fixtures/bottles.json'), 'utf8');
        const records = recordsOf(JSON.parse(raw) as unknown);
        const record = records.find((item) => item.status === 'replied' && item.reply !== null);
        if (record === undefined || record.reply === null) {
          throw new Error('Seeded fixture has no replied bottle with a verified reply');
        }
        return record;
      }

      async function stubApis(page: Page, record: BottleRecord): Promise<void> {
        await page.route('**/api/session', (route) =>
          route.fulfill({ status: 200, json: { authenticated: true, uid: record.senderUid, username: record.senderUsername } }),
        );
        await page.route('**/api/bottles', (route) =>
          route.fulfill({ status: 200, json: { bottles: [record] } }),
        );
        await page.route('**/api/bottles/*/state', (route) =>
          route.fulfill({
            status: 200,
            json: {
              status: 'replied',
              reply: record.reply,
              replyBottleId: record.replyBottleId,
              updatedAt: new Date().toISOString(),
            } satisfies BottleState,
          }),
        );
        await page.route('**/api/bottles/*/open', (route) =>
          route.fulfill({ status: 200, json: { ...record, status: 'opened', openedAt: new Date().toISOString() } }),
        );
      }

      test('reduced motion collapses to a 200ms crossfade with all reply content present', async ({ page }) => {
        const record = await fixtureBottle();
        await stubApis(page, record);
        await page.goto(`/shore?replied=${record.id}`);
        const tile = page.getByTestId('reply-bottle');
        await expect(tile).toHaveAttribute('data-motion', 'reduced');
        await expect(page.getByTestId('reply-text')).toContainText(record.reply?.text ?? '');
        await expect(page.getByTestId('verified-username')).toContainText(record.reply?.authorUsername ?? '');
        const transform = await tile.evaluate((element) => getComputedStyle(element).transform);
        expect(transform).toBe('none');
        const duration = await tile.evaluate((element) => {
          const animations = element.getAnimations();
          const first = animations[0];
          if (first === undefined || first.effect === null) return 0;
          return first.effect.getTiming().duration;
        });
        expect(Number(duration)).toBeLessThanOrEqual(200);
      });

      test('keyboard reaches the bottle tile and the recipient Reply control with a visible ring', async ({ page }) => {
        const record = await fixtureBottle();
        await stubApis(page, record);
        await page.goto('/shore');
        const seen: string[] = [];
        for (let index = 0; index < 12; index += 1) {
          await page.keyboard.press('Tab');
          const testId = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '');
          if (testId !== '') seen.push(testId);
        }
        expect(seen).toContain('bottle-tile');
        await page.getByTestId('bottle-tile').focus();
        await expect(page.getByTestId('bottle-tile')).toBeFocused();
        const outline = await page.getByTestId('bottle-tile').evaluate(
          (element) => getComputedStyle(element).outlineWidth,
        );
        expect(outline).not.toBe('0px');
        await page.goto(`/bottle/${record.id}`);
        await expect(page.getByTestId('reply-submit')).toBeVisible();
        await page.getByTestId('reply-submit').focus();
        await expect(page.getByTestId('reply-submit')).toBeFocused();
        await expect(page.getByTestId('reply-submit')).toContainText('Reply');
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/accessibility.spec.ts`
      Expected: FAIL — `data-motion="reduced"` is never set.

- [ ] **Step 3: Implement the keyboard-safe 200ms crossfade fallback**

      ```tsx
      'use client';

      import Link from 'next/link';
      import { motion } from 'framer-motion';
      import { MOTION } from '../lib/motion/constants';

      // Requires: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }

      // Provides: function ReducedMotionFallback(props: ReplyBottleProps): JSX.Element
      export function ReducedMotionFallback(props: ReplyBottleProps): JSX.Element {
        return (
          <section aria-label="Replied bottle, reduced motion">
            <style>{`
              [data-testid="reply-bottle"]:focus-visible{outline:3px solid #0b3d91;outline-offset:2px}
              @keyframes shoreline-crossfade{from{opacity:0}to{opacity:1}}
              [data-testid="reply-bottle"][data-motion="reduced"]{animation:shoreline-crossfade 200ms linear}
            `}</style>
            <motion.button
              type="button"
              data-testid="reply-bottle"
              data-state={props.status}
              data-motion="reduced"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: MOTION.reducedMs / 1000 }}
              style={{ transform: 'none' }}
            >
              <span data-testid="cork" aria-hidden="true">▣ Cork</span>
              <svg data-testid="wet-ink" viewBox="0 0 2 2" width="2" height="2" aria-hidden="true">
                <path d="M0 1 L2 1" stroke="#1d4ed8" strokeDashoffset="0" />
              </svg>
              <span data-testid="state-label">↩ Replied — verified reply</span>
              <blockquote>{props.note}</blockquote>
              {props.reply !== null && (
                <div data-testid="verified-reply">
                  <p data-testid="reply-text">{props.reply.text}</p>
                  <p data-testid="verified-username">Verified Pi username: {props.reply.authorUsername}</p>
                </div>
              )}
            </motion.button>
            {props.href !== undefined && (
              <Link data-testid="return-control" href={props.href}>Return to bottle</Link>
            )}
            <Link data-testid="return-control-shore" href="/shore">Return to shore</Link>
          </section>
        );
      }
      ```

- [ ] **Step 4: Route the full sequence through the fallback when motion is reduced**

      ```tsx
      'use client';

      import Link from 'next/link';
      import { motion, useReducedMotion } from 'framer-motion';
      import { MOTION } from '../lib/motion/constants';
      import { ReducedMotionFallback } from './ReducedMotionFallback';

      // Requires: function ReplyBottle(props: ReplyBottleProps): JSX.Element
      // Requires: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }

      export function ReplyBottle(props: ReplyBottleProps): JSX.Element {
        const prefersReducedMotion = useReducedMotion();
        if (prefersReducedMotion === true) {
          return <ReducedMotionFallback {...props} />;
        }

        const state: BottleStatus = props.status;
        const verifiedReply: BottleReply | null = props.reply;
        const shouldAnimate = state === 'replied' && verifiedReply !== null && props.autoPlay !== false;

        return (
          <section aria-label="Replied bottle shelf">
            <style>{`
              [data-testid="reply-bottle"]:focus-visible{outline:3px solid #0b3d91;outline-offset:2px}
              @keyframes shoreline-wet-ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
              [data-motion="full"] [data-testid="wet-ink"]{stroke-dasharray:1;stroke-dashoffset:1;animation:shoreline-wet-ink 480ms cubic-bezier(0.22,1,0.36,1) 420ms forwards}
            `}</style>
            <motion.button
              type="button"
              data-testid="reply-bottle"
              data-state={state}
              data-motion={shouldAnimate ? 'full' : 'idle'}
              data-duration-ms={MOTION.durationMs}
              aria-label={`Bottle ${state}`}
              initial={shouldAnimate ? { rotate: -14, y: 16, opacity: 0.6 } : false}
              animate={{ rotate: 0, y: 0, opacity: 1 }}
              transition={shouldAnimate ? { ...MOTION.spring, delay: 0.9 } : { duration: 0 }}
            >
              <motion.span
                data-testid="cork"
                aria-hidden="true"
                initial={shouldAnimate ? { y: 0, rotate: 0 } : false}
                animate={shouldAnimate ? { y: -24, rotate: -14 } : { y: 0, rotate: 0 }}
                transition={shouldAnimate ? { duration: 0.18, delay: 0.24, ease: MOTION.inkEase } : { duration: 0 }}
              >
                ▣ Cork
              </motion.span>
              <svg viewBox="0 0 120 60" width="120" height="60" aria-hidden="true">
                <path d="M60 8 C 40 20, 30 40, 18 52" fill="none" stroke="#3b2314" strokeWidth="2" />
                <motion.path
                  data-testid="wet-ink"
                  d="M60 8 C 40 20, 30 40, 18 52"
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth="3"
                  initial={shouldAnimate ? { pathLength: 0 } : false}
                  animate={{ pathLength: 1 }}
                  transition={shouldAnimate ? { duration: 0.48, delay: 0.42, ease: MOTION.inkEase } : { duration: 0 }}
                />
              </svg>
              <span data-testid="state-label">↩ Replied — verified reply</span>
              <blockquote data-testid="original-note">{props.note}</blockquote>
              {verifiedReply !== null && (
                <div data-testid="verified-reply">
                  <p data-testid="reply-text">{verifiedReply.text}</p>
                  <p data-testid="verified-username">Verified Pi username: {verifiedReply.authorUsername}</p>
                </div>
              )}
            </motion.button>
            {props.href !== undefined && (
              <Link data-testid="reply-bottle-href" href={props.href}>Open the new bottle</Link>
            )}
          </section>
        );
      }
      ```

- [ ] **Step 5: Gate**

      Run: `npx playwright test tests/e2e/accessibility.spec.ts`
      Expected: PASS

- [ ] **Step 6: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `feat(a11y): add reduced-motion crossfade and keyboard states`

---

### Task 3.6: Motion performance and offline mock mode

**Files:**
- Create: `tests/e2e/performance.spec.ts`
- Modify: `lib/motion/constants.ts`

**Depends on:** Task 3.4, Task 3.5
**Effort:** medium
**Model tier:** standard
**Provides:** `const ANIMATED_PROPERTIES: readonly string[]`
**Requires:** `function ReplyBottle(props: ReplyBottleProps): JSX.Element`

- [ ] **Step 1: Write the failing performance/offline E2E test**

      ```ts
      import { test, expect, type Page } from '@playwright/test';
      import { readFile } from 'node:fs/promises';
      import { join } from 'node:path';
      import { ANIMATED_PROPERTIES } from '../../lib/motion/constants';

      // Requires: function ReplyBottle(props: ReplyBottleProps): JSX.Element (rendered by app/shore/page.tsx)
      type BottleStatus = 'sent' | 'opened' | 'replied';
      interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
      interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }

      function recordsOf(value: unknown): BottleRecord[] {
        if (Array.isArray(value)) return value as BottleRecord[];
        if (typeof value === 'object' && value !== null && 'bottles' in value) {
          const bottles = (value as { bottles: unknown }).bottles;
          if (Array.isArray(bottles)) return bottles as BottleRecord[];
        }
        return [];
      }

      function kebabCase(key: string): string {
        return key.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
      }

      async function offlineFixtures(page: Page, record: BottleRecord): Promise<void> {
        await page.route('**/*', (route) => {
          const url = new URL(route.request().url());
          const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
          if (local || url.protocol === 'data:') void route.continue();
          else void route.abort();
        });
        await page.route('**/api/session', (route) =>
          route.fulfill({ status: 200, json: { authenticated: true, uid: record.senderUid, username: record.senderUsername } }),
        );
        await page.route('**/api/bottles', (route) =>
          route.fulfill({ status: 200, json: { bottles: [record] } }),
        );
        await page.route('**/api/bottles/*/state', (route) =>
          route.fulfill({
            status: 200,
            json: {
              status: 'replied',
              reply: record.reply,
              replyBottleId: record.replyBottleId,
              updatedAt: new Date().toISOString(),
            },
          }),
        );
      }

      test('motion uses only transform, opacity and stroke-dashoffset and completes offline', async ({ page }) => {
        const raw = await readFile(join(process.cwd(), 'tests/fixtures/bottles.json'), 'utf8');
        const records = recordsOf(JSON.parse(raw) as unknown);
        const record = records.find((item) => item.status === 'replied' && item.reply !== null);
        if (record === undefined || record.reply === null) {
          throw new Error('Seeded fixture has no replied bottle with a verified reply');
        }
        await offlineFixtures(page, record);
        await page.goto(`/shore?replied=${record.id}`);
        await page.waitForTimeout(500);

        const animatedProperties = await page.evaluate(() => {
          const properties: string[] = [];
          for (const animation of document.getAnimations()) {
            const effect = animation.effect as KeyframeEffect | null;
            if (effect === null) continue;
            for (const frame of effect.getKeyframes()) {
              for (const key of Object.keys(frame)) {
                if (key === 'offset' || key === 'computedOffset' || key === 'easing' || key === 'composite') continue;
                properties.push(key);
              }
            }
          }
          return properties;
        });
        expect(animatedProperties.length).toBeGreaterThan(0);
        for (const property of animatedProperties) {
          expect(ANIMATED_PROPERTIES).toContain(kebabCase(property));
        }
        expect(await page.locator('canvas').count()).toBe(0);
        await expect(page.getByTestId('reply-bottle')).toHaveAttribute('data-state', 'replied', { timeout: 1200 });
        await expect(page.getByTestId('reply-text')).toContainText(record.reply.text);
      });
      ```

- [ ] **Step 2: Run to confirm it fails**

      Run: `npx playwright test tests/e2e/performance.spec.ts`
      Expected: FAIL — `ANIMATED_PROPERTIES` is not exported from `lib/motion/constants`.

- [ ] **Step 3: Export the animation allowlist**

      ```ts
      // Provides: const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
      export const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 } = {
        durationMs: 1200,
        spring: { type: 'spring', stiffness: 180, damping: 18 },
        inkEase: [0.22, 1, 0.36, 1],
        reducedMs: 200,
      };

      // Provides: const ANIMATED_PROPERTIES: readonly string[]
      export const ANIMATED_PROPERTIES: readonly string[] = ['transform', 'opacity', 'stroke-dashoffset'];
      ```

- [ ] **Step 4: Gate**

      Run: `npx playwright test tests/e2e/performance.spec.ts`
      Expected: PASS

- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**

      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly those declared paths itself, with the message below.

      Message: `test(motion): assert transform-only animation and offline fixtures`
