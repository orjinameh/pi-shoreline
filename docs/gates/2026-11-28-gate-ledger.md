# Gate ledger — Pi Next Hackathon / Pi Shoreline

- Date: 2026-11-28
- Pass: closing (build reported green; orchestrator committed through `2c6b5a6`, demo tollgate `6c833d1`)
- One ledger per campaign — extend this file, never fork another.
- Invariant: no gate executes until the user names that gate (or an explicitly named batch). Silence is a no.

## Session card (re-probed in this session)

| Tollgate row | Result |
|---|---|
| 5 — browser MCP (`claude-in-chrome`) | FAIL — no browser tool exposed in this session |
| 6 — computer-use | FAIL — no computer-use tool exposed |
| 7 — email inbox | FAIL — no inbox tool exposed |
| 8 — wallet / burner permission | N-A — Pi app has no wallet or payment rail |
| 15 — cross-session env store | PASS — `~/.bashrc` writable; secret values never enter the repo |

Consequence: browser-dependent Tier-A gates are classified A but their **status is blocked** until the granting tool is available or the user performs the gate directly. No gate below was executed.

## Gate inventory

| # | Gate | Tier | Pass | Tool plan | Human moment | Risk note | Status |
|---|---|---|---|---|---|---|---|
| 1 | `ship-and-handoff:4.4` prep — write `docs/gates/pi-sandbox-accounts.md`, pass `npm run check:registration` | A | closing | Bash + npm gate | none | Checklist only; no uid, username or token in repo | done — 2026-11-28, prep doc written, `npm run check:registration` PASS |
| 2 | Developer Web Console sandbox app, two genuine sandbox Pi accounts (sender + recipient), registered development URL, Pi Sign-in verified in Pi Browser (4.4 human actions) | C | closing | human in Pi Browser + Developer Web Console | user creates both accounts, verifies sign-in, registers URL | Identity accounts; credentials stay in user-held storage | pending — human-only; prerequisite for the real money shot |
| 3 | Pi Platform API key issuance (`PI_API_KEY`) | A | closing | `claude-in-chrome` + granted inbox (CAPTCHA/OTP inline) | none | Store under the env-var name in a git-ignored `.env` / shell profile; never commit | blocked — rows 5 and 7 FAIL; user may do directly |
| 4 | `ship-and-handoff:4.5` prep — write `docs/gates/deployment.md`, pass `npm run check:deploy` | A | closing | Bash + npm gate | none | Only public URLs recorded; no invented values | done — 2026-11-28, prep doc written, `npm run check:deploy` PASS |
| 5 | MongoDB Atlas M0 + free Node-capable PaaS signup, env vars (`PI_MODE=sandbox`, `MONGODB_URI`, `PI_API_KEY`, `PI_BASE_URL`, `PORT`, `PRIVACY_CONTACT_EMAIL`), deploy | A | closing | `claude-in-chrome` + Bash/`gh` + granted inbox | none | $0 free tiers only; secret values set in provider UI, never in repo | blocked — rows 5 and 7 FAIL; user may do directly |
| 6 | Flip `orjinameh/pi-shoreline` private → public | A | closing | `gh` (identity re-read via `gh auth status` first) | none | Intentional source exposure at submission time | done — 2026-11-28, `gh auth status` confirmed `orjinameh`, `gh repo edit --visibility public` succeeded; verified `orjinameh/pi-shoreline PUBLIC` |
| 7 | Capture preview images from the running app; record live URL, privacy URL, logo URL, preview URLs in `docs/gates/deployment.md` | A | closing | Playwright (available via shell) + Bash | none | Public URLs only; repo is public | done — 2026-11-28, six live-app captures stored in `docs/gates/previews/`; mock captures visibly badged; URLs recorded in deployment record; `npm run check:deploy` PASS |
| 8 | Demo video production | — | closing | demo-studio seat (not concierge) | — | Submission draft's `demo video URL` comes from here | blocked — demo-studio tollgate FAIL (row 10 ffmpeg, row 5 browser MCP) and gate 2 |
| 9 | Resolve all `TBD-post-build:` lines in `docs/gates/submission-draft.md` and `README.md`, pass `npm run check:submission` | A | closing | Bash + npm gate | none | Needs gates 5, 7 and 8; never invent URLs | blocked — dependencies unresolved |
| 10 | Fill Developer Web Console submission form and save platform draft | A | closing | `claude-in-chrome` (live identity re-read first) | none | No submit yet; form only | blocked — gates 8 and 9 plus row 5 FAIL |
| 11 | Final Submit before 2027-01-05 23:59 PT / 2027-01-06 07:59 UTC | C | closing | human | user presses Submit in the Developer Web Console | Irreversible | pending — human-only |

## Recommended order

Dependencies first: **2** (human accounts) → **3/5** (key, signup, deploy) → **6** (public repo) → **7/8** (preview images and video) → **9** (resolve draft) → **10** (form draft) → **11** (human Submit). Gates 1 and 4 are documentation prep only and can be run as soon as consented.

## Live probe observation (2026-11-28)

The user supplied `https://pi-shoreline.vercel.app` as a deploy URL. Read-only probes found:

- `/`, `/privacy`, `/logo.svg` → 200, PiNet CSP present, no `X-Frame-Options`.
- Production CSP blocked Next.js inline bootstrap scripts → app never hydrated (fixed in code at `74e14f3`; **redeploy required**).
- `/api/session` timed out and `/bottle/nonexistent` returned 500. Reproduced locally: `PI_MODE=sandbox` with no reachable `MONGODB_URI` makes `instrumentation.ts` block on `client.connect()` to the default `mongodb://127.0.0.1:27017`, hanging all requests. Gate 5's `MONGODB_URI` must be set to a reachable Atlas M0 URI and the app redeployed.

That finding was superseded after the redeploy of `7c93d6d`. Gates 1 and 4 were consented by the user and are now complete; the live URL is healthy and serving the current build.

## Live verification after the layout/motion push (2026-11-28)

- Vercel began serving the new server-rendered shore (marker `shore-dock`) about 35 seconds after the push of `7c93d6d`.
- `/api/health` returned `ok: true`, `piMode: sandbox`, `dependenciesReady: true`, `bootError: null`, `configError: null`, `mongoUriScheme: mongodb+srv`, `piApiKeySet: false`.
- `/api/auth/verify` with a fake token returned 502 `upstream_unavailable` with a sanitized body.
- Gate 1 doc `docs/gates/pi-sandbox-accounts.md` and gate 4 doc `docs/gates/deployment.md` were written; both npm prep checks pass.
- `PI_API_KEY` is still unset, so Notification Center delivery remains blocked; two real sandbox Pi accounts and final registration remain human gate 2.

## Preview captures (gate 7, 2026-11-28)

User consented to public-repo preview images. Six PNGs were captured from the live app with Playwright and stored under `docs/gates/previews/`: desktop and mobile guest shore, privacy page, compose/pending tile, inbox, and reply-bottle money-shot UI. The last three use fixture data and carry a visible `MOCK DATA PREVIEW` badge; they are not a substitute for the real identity-verified money shot. Public raw URLs are recorded in `docs/gates/deployment.md`, and `npm run check:deploy` still passes.

## Root cause and fix (2026-11-28, after live re-probe)

The fast `/api/session` 500 was **not** only a missing `MONGODB_URI`. In a production
Next.js build, `instrumentation.ts` and route handlers are bundled separately, so
module-scoped dependency state was never visible to the routes: every API call that
needed the session store or repository failed with `API dependencies are not
configured`. Reproduced locally in a production build with `PI_MODE=mock` (a valid
config), then fixed by sharing dependencies and boot errors through `globalThis`.

Boot failures are now caught instead of taking down the server: public pages and
unauthenticated `/api/session` still respond, and `/api/health` reports the exact
sanitized reason (invalid mode, malformed URI, unreachable Atlas, etc.). Verified
locally in production builds for both a valid mock config and a deliberately broken
Mongo URI; unit 58/58 and Playwright 12/12 remain green. A redeploy is still required
before the live URL can be accepted.

## Consent record

Gates 1 and 4: user consented on 2026-11-28 and executed after the redeploy was verified healthy. Gate 6: user consented and executed 2026-11-28. Gate 7: user consented and executed 2026-11-28 after being told the repo is public. All other gates: no consent.
