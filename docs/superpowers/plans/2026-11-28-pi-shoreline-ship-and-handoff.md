# Ship and Handoff Implementation Plan

**Goal:** Make the built Pi Shoreline app compliant, deployable, honestly documented and ready for a human to paste into the Developer Web Console before the deadline.
**Architecture:** This subsystem adds the public privacy/compliance surface and CSP headers, then locks the judge-facing README to the R1 web-app schema. It finishes with three human-gated checklists whose artifacts the executor prepares and verifies while a human performs every account, secret, deploy and submission action; no external approval or paid resource is on the critical path.
**Tech Stack:** Node ≥ 20, TypeScript strict/ESM, Next.js App Router (version pinned by foundation task 1.1 `package.json`), Vitest (version pinned by foundation task 1.5 `package.json`), Playwright (version pinned by foundation task 1.5 `package.json`), Pi Platform sandbox SDK, MongoDB driver (foundation task 1.3). All config values stay in env var names; no values in the repo.

---

### Task 4.1: Privacy policy, logo and compliance page

**Files:**
- Create: `app/privacy/page.tsx`
- Create: `public/logo.svg`
- Create: `tests/e2e/privacy.spec.ts`

**Depends on:** Task 3.1
**Effort:** medium
**Model tier:** standard
**Provides:** `function PrivacyPage(): JSX.Element`, `public/logo.svg`
**Requires:** `function GuestShore(): JSX.Element`

- [ ] **Step 1: Write the failing E2E spec**
      ```ts
      import { expect, test } from '@playwright/test';

      // Upstream contract consumed verbatim from shore-and-motion task 3.1:
      // function GuestShore(): JSX.Element
      // That component serves the guest shore at "/"; this spec starts there as an
      // unauthenticated guest and follows the privacy route without a session.

      test.describe('privacy compliance surface', () => {
        test('is reachable from the guest shore and discloses essential-only collection', async ({ page }) => {
          const shoreResponse = await page.goto('/');
          expect(shoreResponse?.ok()).toBe(true);
          await expect(page.locator('body')).toBeVisible();

          const privacyResponse = await page.goto('/privacy');
          expect(privacyResponse?.ok()).toBe(true);
          await expect(page).toHaveURL(/\/privacy$/);

          const main = page.locator('main');
          await expect(main).toContainText('Privacy Policy');
          await expect(main).toContainText('essential');
          await expect(main).toContainText('Pi uid');
          await expect(main).toContainText('username');
          await expect(main).toContainText('bottle notes');
          await expect(main).toContainText('replies');
          await expect(main).toContainText('session token');
          await expect(main).toContainText('no payment data');
          await expect(main).toContainText('no third-party login');
          await expect(main).toContainText('retention');
          await expect(main).toContainText('deletion');
          await expect(main).toContainText('PRIVACY_CONTACT_EMAIL');
          await expect(main).toContainText('sandbox');
        });

        test('serves a real bottle logo mark', async ({ request }) => {
          const response = await request.get('/logo.svg');
          expect(response.ok()).toBe(true);
          expect(response.headers()['content-type']).toContain('image/svg+xml');
          const body = await response.text();
          expect(body.trimStart()).toContain('<svg');
          expect(body).toContain('<path');
        });
      });
      ```

- [ ] **Step 2: Run to confirm it fails**
      Run: `npx playwright test tests/e2e/privacy.spec.ts`
      Expected: FAIL — `/privacy` returns 404 and `/logo.svg` is missing.

- [ ] **Step 3: Implement the privacy page**
      ```tsx
      const privacyContactEnvName = 'PRIVACY_CONTACT_EMAIL';

      export function PrivacyPage(): JSX.Element {
        const configuredContact = process.env[privacyContactEnvName];

        return (
          <main className="mx-auto max-w-2xl p-6 leading-relaxed">
            <h1 className="mb-4 text-2xl font-semibold">Privacy Policy</h1>
            <p className="mb-4">
              Data collection is essential-only: no payment data and no third-party login. We store
              only your Pi uid and Pi username from the verified Pi access token, the bottle notes
              and replies you create, and the session token that keeps you signed in.
            </p>
            <p className="mb-4">
              Retention: bottle records persist so the two-sided exchange remains available to the
              two verified Pioneers; session tokens expire. To request deletion of your data,
              contact the privacy address configured through the <code>{privacyContactEnvName}</code>
              {configuredContact ? ` (${configuredContact})` : ''} environment variable.
            </p>
            <p>
              Status: this deployment is sandbox-only. No mainnet listing, no payments and no
              external approval are involved in this version of Pi Shoreline.
            </p>
          </main>
        );
      }

      export default PrivacyPage;
      ```

- [ ] **Step 4: Implement the logo asset**
      ```svg
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Pi Shoreline bottle">
        <rect width="64" height="64" rx="14" fill="#0b3d5c"/>
        <path d="M27 8h10v9l5 7v20a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7V24l5-7z" fill="#f6f1e7"/>
        <path d="M26 17h12" stroke="#0b3d5c" stroke-width="3" stroke-linecap="round"/>
        <path d="M29 35c4-5 7 5 11 0" fill="none" stroke="#1d7fa8" stroke-width="3" stroke-linecap="round"/>
        <circle cx="32" cy="46" r="3" fill="#1d7fa8"/>
      </svg>
      ```

- [ ] **Step 5: Run to confirm it passes**
      Run: `npx playwright test tests/e2e/privacy.spec.ts`
      Expected: PASS

- [ ] **Step 6: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git.
      Message: `feat(compliance): add privacy policy and Pi-guideline logo`

---

### Task 4.2: Deploy configuration and environment contract

**Files:**
- Create: `next.config.ts`
- Modify: `.env.example`
- Create: `docs/gates/env-vars.md`
- Create: `tests/unit/deploy-config.test.ts`

**Depends on:** Task 1.2, Task 1.5, Task 2.2, Task 4.1
**Effort:** medium
**Model tier:** top
**Provides:** `docs/gates/env-vars.md`, `next.config.ts headers`
**Requires:** `function loadConfig(env: NodeJS.ProcessEnv): AppConfig`, `check:human-gates`

- [ ] **Step 1: Write the failing unit test**
      ```ts
      import { readFileSync } from 'node:fs';
      import { describe, expect, it } from 'vitest';

      // Cross-plan contracts pasted verbatim:
      // function loadConfig(env: NodeJS.ProcessEnv): AppConfig
      // check:human-gates

      const read = (relativePath: string): string =>
        readFileSync(new URL(`../../${relativePath}`, import.meta.url), 'utf8');

      describe('deploy configuration', () => {
        it('sets the PiNet CSP headers and never sets X-Frame-Options', () => {
          const config = read('next.config.ts');
          expect(config).toContain("frame-ancestors 'self' https://*.pinet.com https://*.minepi.com");
          expect(config).toContain(
            "connect-src 'self' https://sdk.minepi.com https://socialchain.app https://api.minepi.com",
          );
          expect(config).toContain("key: 'Content-Security-Policy'");
          expect(config).not.toContain('X-Frame-Options');
        });

        it('documents env var names and purposes only, never values', () => {
          const doc = read('docs/gates/env-vars.md');
          for (const name of ['PI_MODE', 'MONGODB_URI', 'PI_API_KEY', 'PI_BASE_URL', 'PORT']) {
            expect(doc).toContain(name);
          }
          expect(doc).not.toMatch(/[A-Z][A-Z0-9_]*\s*=\s*\S+/);
          expect(doc).not.toMatch(/https?:\/\//);
        });
      });
      ```

- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/unit/deploy-config.test.ts`
      Expected: FAIL — `next.config.ts` has no PiNet headers and `docs/gates/env-vars.md` is missing.

- [ ] **Step 3: Add the PiNet headers to next.config.ts**
      ```ts
      import type { NextConfig } from 'next';

      // Config loader from foundation task 1.2 (verbatim):
      // function loadConfig(env: NodeJS.ProcessEnv): AppConfig
      // Human-gated checklist contract consumed downstream (verbatim): check:human-gates

      const PI_NET_CSP = [
        "default-src 'self'",
        "script-src 'self' https://sdk.minepi.com",
        "connect-src 'self' https://sdk.minepi.com https://socialchain.app https://api.minepi.com",
        "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com",
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline'",
      ].join('; ');

      const nextConfig: NextConfig = {
        async headers() {
          return [
            {
              source: '/:path*',
              headers: [{ key: 'Content-Security-Policy', value: PI_NET_CSP }],
            },
          ];
        },
      };

      export default nextConfig;
      ```

- [ ] **Step 4: Refresh the local env example**
      ```dotenv
      # Local example only. Copy to .env.local and fill values there; never commit filled values.
      PI_MODE=mock
      MONGODB_URI=
      PI_API_KEY=
      PI_BASE_URL=https://api.minepi.com
      PORT=3000
      ```

- [ ] **Step 5: Write the environment contract document**
      ```markdown
      # Deployment environment contract

      Runtime configuration is read only through the config loader from foundation task 1.2
      (`function loadConfig(env: NodeJS.ProcessEnv): AppConfig`). This document records names and
      purposes only. Values live in the provider UI or in a local `.env.local`, never in this repo.

      | Name | Purpose |
      |---|---|
      | PI_MODE | Selects `sandbox` for Pi Browser/Developer Web Console or `mock` for offline local and CI runs. |
      | MONGODB_URI | Connection string for the MongoDB database: Atlas M0 in deployment, local or memory server in tests. |
      | PI_API_KEY | Pi Platform credential used by the verified Pi SDK adapter; set only in the provider UI. |
      | PI_BASE_URL | Base URL of the Pi Platform API used for the backend verification call. |
      | PORT | HTTP port used by the Node/Next server on the PaaS. |

      The privacy deletion-request address is configured in the same provider UI with the
      `PRIVACY_CONTACT_EMAIL` name; no address value is recorded here.
      ```

- [ ] **Step 6: Run to confirm it passes**
      Run: `npx vitest run tests/unit/deploy-config.test.ts`
      Expected: PASS

- [ ] **Step 7: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git.
      Message: `feat(deploy): add PiNet CSP headers and environment contract`

---

### Task 4.3: Schema-locked README (R1-web-app v1)

**Files:**
- Create: `README.md`

**Depends on:** Task 1.5, Task 3.6, Task 4.2
**Effort:** medium
**Model tier:** standard
**Provides:** `README.md`
**Requires:** `check:readme`

Schema selection: `R1-web-app v1` (hosted UI / full-stack app; the product is what you click). The `## Contract addresses` optional section is omitted because v1 has no on-chain rail. No event-overlay stamp suffix and no event-overlay headings: the event page mandates no README sections.

Resolved headings in locked order:

```text
# Pi Shoreline
## Demo
## What it does
## Quickstart
## Built at Pi Next Hackathon 2026
## How it works
## Tech stack
## Run locally
## Roadmap
## License
```

Stamp line 1 is exactly: `<!-- readme-schema: R1-web-app v1 -->`

TBD lines carried in the body for the closing pass: `TBD-post-build:public demo video URL`, `TBD-post-build:live demo URL`, `TBD-post-build:public repository URL`.

- [ ] **Step 1: Confirm the conformance check fails before the README exists**

      Run: `npm run check:readme`
      Expected: FAIL — `README.md` is missing (conformance script from foundation task 1.5).

- [ ] **Step 2: Write the schema-locked README**
      ````markdown
      <!-- readme-schema: R1-web-app v1 -->

      # Pi Shoreline

      A durable 1:1 reply bottle for verified Pioneers — a real Pi-authenticated reply springs it back with wet-ink writing.

      ## Demo

      TBD-post-build:public demo video URL
      TBD-post-build:live demo URL
      TBD-post-build:public repository URL

      ## What it does

      A personal note dropped into a busy chat gets buried, and the sender never learns it landed. Pi Shoreline turns that note into a persistent bottle between two verified Pioneers. Guests can browse the shoreline before signing in; only Pi Authentication can create, open or answer a bottle. A real reply marks the original bottle replied and creates a new bottle back to the sender, so the exchange stays available as a two-sided record. When the sender returns, polling surfaces the verified reply and the bottle springs back with wet-ink writing. There is no payment rail by design.

      ## Quickstart

      ```sh
      npm install
      npm run dev
      ```

      In `PI_MODE=mock`, the Pi adapter and repository use local fixtures: open the local shore, compose a note, open the seeded recipient bottle, reply, and watch the sender tile move to the replied state without any external service. Run the same mock flow in CI with:

      ```sh
      PI_MODE=mock npm run test:e2e
      ```

      ## Built at Pi Next Hackathon 2026

      Built during Pi Next Hackathon 2026 for the Pi App via Developer Web Console (Recommended) track — not SoloHost. Team: solo builder (orjinameh) plus an autonomous multi-agent build system. The event build covers the guest shore, Pi Sign-in only, the persistent bottle exchange, the signature return motion, the privacy policy and the free-tier sandbox deployment.

      ## How it works

      `Pi.authenticate` issues an access token that the backend verifies through Pi Platform `GET /v2/me`; a verified uid is the only identity used for ownership checks. A bottle is stored with `sent`, `opened` or `replied` state in MongoDB (memory server in tests). Opening is owner-only; replying verifies the replier's own Pi identity, marks the original `replied` and atomically inserts a new bottle with `replyToId`. Notification Center deep links are best-effort and retryable; polling the bottle state is authoritative. The return motion uses SVG path length plus a spring transform, with a reduced-motion crossfade that keeps all text visible.

      ## Tech stack

      Node ≥ 20, TypeScript strict / ESM, Next.js App Router and Node backend, MongoDB official Node driver, Pi Platform sandbox SDK, framer-motion and SVG for motion, Vitest and Playwright for gates.

      ## Run locally

      | Env var name | Purpose |
      |---|---|
      | PI_MODE | `mock` locally and in CI; `sandbox` on the deployed app. |
      | MONGODB_URI | Database connection; use a local instance or the test memory server. |
      | PI_API_KEY | Pi Platform credential; leave unset in `mock`. |
      | PI_BASE_URL | Base URL for the Pi Platform verification call. |
      | PORT | Local HTTP port. |

      Copy `.env.example` to `.env.local`, run `npm run dev`, and use the mock flow above for the full local demo. Never commit filled values.

      ## Roadmap

      v1 is sandbox-only and has no payment rail, no chain relay and no third-party login. Notification delivery can be flaky, so polling remains the deterministic source of truth. Mainnet listing and public repository access are post-event work, not required for the demo.

      ## License

      MIT. The canonical repository carries the license file.
      ````

- [ ] **Step 3: Run the conformance gate**

      Run: `npm run check:readme`
      Expected: PASS

- [ ] **Step 4: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git.
      Message: `docs: add schema-locked R1 web-app README`

---

### Task 4.4: Provision Pi Developer Web Console app and two sandbox accounts — HUMAN GATE

**Files:**
- Create: `docs/gates/pi-sandbox-accounts.md`

**Depends on:** Task 1.5, Task 4.2
**Effort:** medium
**Model tier:** top
**Provides:** `docs/gates/pi-sandbox-accounts.md`
**Requires:** `check:human-gates`

This is a human-gated account operation — never auto-run by the orchestrator. EXECUTOR ONLY PREPARES the checklist and runs the check. A HUMAN creates the Developer Web Console app in sandbox mode, registers the PaaS development URL, and creates two genuine sandbox Pi accounts (sender and recipient). No external approval and no paid resource is required.

- [ ] **Step 1: Confirm the registration check fails before the checklist exists**

      Run: `npm run check:registration`
      Expected: FAIL — `docs/gates/pi-sandbox-accounts.md` is missing.

- [ ] **Step 2: Write the registration checklist**
      ```markdown
      # Pi sandbox registration

      This checklist is prepared by the executor. A human performs every console and account action
      below; the executor only writes this file and runs the registration check.
      This is a human-gated account operation — never auto-run by the orchestrator.
      No external approval and no paid resource is required.

      ## Accounts

      - Account A — the sender sandbox Pi account, created by a human as a genuine Pioneer. Its uid
        and username stay in secure human-held storage; its access token is supplied only through
        environment variables at deploy time and is never written into this repository.
      - Account B — the recipient sandbox Pi account, created by a human as a second genuine
        Pioneer. Its uid and username stay in secure human-held storage; its access token is
        supplied only through environment variables at deploy time and is never written into this
        repository.
      - A human verifies that both accounts are sandbox accounts and that each can complete Pi
        Sign-in in the Pi Browser before the two-account demo rehearsal.
      - No uid, username, token or other account value is recorded in this file.

      ## Development URL

      - A human creates the Pi Developer Web Console app in sandbox mode and registers the
        PaaS development URL there.
      - The registered development URL is held by the human alongside the account credentials;
        the repository records only that registration is required. The public live URL is recorded
        in `docs/gates/deployment.md` after deploy.
      - No private development URL value belongs in this file.
      ```

- [ ] **Step 3: Run the registration gate**

      Run: `npm run check:registration`
      Expected: PASS

- [ ] **Step 4: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git.
      Message: `docs: record Pi sandbox registration prerequisites`

---

### Task 4.5: Provision MongoDB Atlas M0 and free PaaS deploy — HUMAN GATE

**Files:**
- Create: `docs/gates/deployment.md`

**Depends on:** Task 4.4, Task 4.3
**Effort:** medium
**Model tier:** top
**Provides:** `docs/gates/deployment.md`
**Requires:** `docs/gates/pi-sandbox-accounts.md`

This is a human-gated deploy/secret operation — never auto-run by the orchestrator. EXECUTOR ONLY PREPARES the record and runs the check. A HUMAN signs up for MongoDB Atlas M0 (free) and a free Node-capable PaaS, sets `MONGODB_URI`, `PI_API_KEY` and `PI_MODE` to `sandbox` through the provider UI, deploys, and records the public facts listed below. Budget is $0: no paid resources and no approvals beyond self-serve signup.

- [ ] **Step 1: Confirm the deploy checks fail before the record exists**
      ```sh
      test -f docs/gates/pi-sandbox-accounts.md
      npm run check:deploy
      ```
      Expected: FAIL — `docs/gates/deployment.md` is missing.

- [ ] **Step 2: Write the deployment record**
      ```markdown
      # Deployment record

      This record is prepared by the executor. A human performs the signup, provider UI
      configuration and deploy; the executor only writes this file and runs the deployment check.
      This is a human-gated deploy/secret operation — never auto-run by the orchestrator.
      Budget is $0: MongoDB Atlas M0 and a free Node-capable PaaS, no paid resources and no
      approvals beyond self-serve signup. Sandbox account prerequisites come from
      `docs/gates/pi-sandbox-accounts.md`.

      ## Live URL

      After the deploy, the human writes these public facts as plain lines beginning exactly with
      the label shown in backticks, one value per line, with no credentials or tokens:

      - `Live URL:` followed by the public HTTPS URL of the deployed app.
      - `Privacy policy URL:` followed by the privacy policy URL under that live URL.
      - `Logo asset URL:` followed by the public logo asset URL under that live URL.
      - `Preview image URL:` followed by each public preview image URL captured from the running
        app; repeat the line for more than one preview.
      - `Demo video URL:` followed by the public demo video URL copied from the demo-studio output.
        The executor never invents this value.
      - `Public repository URL:` followed by the public HTTPS URL of the canonical repository once
        access is restored and the repo is made public. The human supplies this value; the executor
        never invents it and no unreachable URL is recorded as fact.

      ## Environment variables

      Names and purposes only; every value is set by a human in the provider UI, never in this repo.

      | Name | Purpose |
      |---|---|
      | PI_MODE | Set to `sandbox` on the deployed app so Pi Browser uses the real sandbox SDK path. |
      | MONGODB_URI | Atlas M0 connection string set in the provider UI. |
      | PI_API_KEY | Pi Platform credential set in the provider UI. |
      | PI_BASE_URL | Base URL for the Pi Platform verification call. |
      | PORT | HTTP port chosen by the PaaS. |
      | PRIVACY_CONTACT_EMAIL | Address used for retention and deletion requests. |
      ```

- [ ] **Step 3: Run the deployment gate**

      Run: `npm run check:deploy`
      Expected: PASS

- [ ] **Step 4: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git.
      Message: `docs: record free-tier deployment prerequisites`

---

### Task 4.6: Resolve submission draft and paste into Developer Web Console — HUMAN GATE

**Files:**
- Modify: `docs/gates/submission-draft.md`

**Depends on:** Task 4.5, Task 4.3
**Effort:** low
**Model tier:** top
**Provides:** `docs/gates/submission-draft.md resolved`
**Requires:** `docs/gates/deployment.md`

This is a human-gated submission — never auto-run by the orchestrator. EXECUTOR ONLY resolves every `TBD-post-build:` line and runs the check. A HUMAN pastes the resolved draft into the Developer Web Console and submits before `2027-01-05 23:59 PT / 2027-01-06 07:59 UTC`. No new fields are invented: each marker is replaced only from `docs/gates/deployment.md` (which carries the public live URL and the demo-studio output's video URL copied by the human).

- [ ] **Step 1: Confirm the submission check fails while TBD lines remain**

      Run: `npm run check:submission`
      Expected: FAIL — unresolved `TBD-post-build:` lines remain in `docs/gates/submission-draft.md`.

- [ ] **Step 2: Resolve each marker from the deployment record**
      ```sh
      node <<'NODE'
      const fs = require('node:fs');

      const deploymentPath = 'docs/gates/deployment.md';
      const draftPath = 'docs/gates/submission-draft.md';
      const deployment = fs.readFileSync(deploymentPath, 'utf8');
      const draft = fs.readFileSync(draftPath, 'utf8');

      function one(label) {
        const match = deployment.match(new RegExp(`^${label}:\\s*(\\S+)`, 'm'));
        if (!match) throw new Error(`${deploymentPath} is missing a ${label}: line`);
        return match[1];
      }

      function many(label) {
        const values = [...deployment.matchAll(new RegExp(`^${label}:\\s*(\\S+)`, 'gm'))].map(
          (match) => match[1],
        );
        if (values.length === 0) throw new Error(`${deploymentPath} is missing a ${label}: line`);
        return values;
      }

      const liveUrl = one('Live URL');
      const repoUrl = one('Public repository URL');
      const privacyUrl = one('Privacy policy URL');
      const logoUrl = one('Logo asset URL');
      const previewUrls = many('Preview image URL');
      const demoVideoUrl = one('Demo video URL');

      const replacements = new Map([
        ['TBD-post-build:Pi-compliant logo asset', logoUrl],
        ['TBD-post-build:preview image URLs', previewUrls.join(', ')],
        ['TBD-post-build:privacy policy URL', privacyUrl],
        ['TBD-post-build:public demo video URL', demoVideoUrl],
        ['TBD-post-build:live demo URL', liveUrl],
        ['TBD-post-build:public repository URL', repoUrl],
      ]);

      let resolved = draft;
      for (const [marker, value] of replacements) {
        if (!resolved.includes(marker)) throw new Error(`submission draft is missing ${marker}`);
        resolved = resolved.replace(marker, value);
      }
      if (/TBD-post-build:/.test(resolved)) {
        throw new Error('unresolved TBD-post-build line remains in submission draft');
      }
      fs.writeFileSync(draftPath, resolved);
      NODE
      ```

- [ ] **Step 3: Run the submission gate**

      Run: `npm run check:submission`
      Expected: PASS

- [ ] **Step 4: Commit (kernel-performed — no agent runs this)**
      The kernel re-runs the gate, scope-checks the worktree against `Files:`, and commits exactly
      those declared paths itself, with the message below. The executor never touches git. The
      human then pastes the draft into the Developer Web Console and submits before the deadline.
      Message: `docs: resolve submission draft build-time facts`
