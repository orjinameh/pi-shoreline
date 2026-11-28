# Pi Shoreline — Design Specification

**Status:** Approved (kickoff + locked idea-forge brief treated as design approval; see Design decisions)
**Spec date:** 2026-11-28
**Source brief:** `docs/idea-forge/2026-11-28-pi-shoreline-brief.md` (V-009, winner)
**Event:** Pi Next Hackathon — https://minepi.com/pi-next/ (E3, retrieved 2026-11-28)
**Project repo (canonical, named by kickoff):** `orjinameh/pi-shoreline` — **not reachable from the authenticated GitHub account at architect time**; all artifacts are written to the local clone at `/workspaces/pi-shoreline` and will be pushed once access is fixed (kickoff decision, 2026-11-28).

---

## 1. Locked frame (transcribed from kickoff + event intel — do not renegotiate)

| Fact | Value | Source |
|---|---|---|
| Product | Pi Shoreline — durable 1:1 reply bottle for verified Pioneers; a real Pi-authenticated reply springs the bottle back to the sender with wet-ink writing | kickoff `PROJECT:` |
| Target track | **Pi App via Developer Web Console (Recommended)** — not SoloHost | kickoff; brief §Target sponsor track(s) |
| Platform mode | Pi Platform **sandbox**; `Pi.init({ version: "2.0", sandbox: true })`; Pi Browser does not inject `window.Pi` | brief §Feasibility notes (E3) |
| Language/runtime | TypeScript strict + ESM, Node ≥ 20, Next.js App Router + Node/TypeScript backend | kickoff `CONSTRAINTS` |
| Hard deadline | **2027-01-05 23:59 PT / 2027-01-06 07:59 UTC** | kickoff; `01-event-intel.md` line 34 (E3) |
| Team / capacity | Solo builder + autonomous multi-agent pool (architect → orchestrator → executors) | kickoff; brief §Event + constraints |
| Money budget | **$0** — sandbox, free tiers and local fixtures only; no paid API, RPC, dataset or hosting | kickoff; brief §Event + constraints |
| Demo constraint | Two genuine sandbox Pi accounts; money shot ≤ 15 s inside a **≤ 3-minute** public video | kickoff; brief §Demo money shot; E3 |
| Execution target | Built in-session by the orchestrator; fresh subagent per task; self-contract tasks; reviewed plan + manifest handoff | kickoff `EXECUTION TARGET` |

**Mainnet-listing obligations in scope (E3, `01-event-intel.md` line 37):** English name, Pi-guideline logo, accurate English description, preview images, PiNet integration, privacy policy, **Pi Authentication as the only login**, **Pi-only transactions** (satisfied vacuously — v1 has no payment rail), essential-data-only collection.

## 2. Design decisions (question → answer → source)

Recorded per the architect's autopilot-style decision discipline; the kickoff and brief answer everything the design dialogue would ask.

| # | Question | Answer | Source |
|---|---|---|---|
| D1 | Which build path? | Developer Web Console Pi App, sandbox; never SoloHost | kickoff `CONSTRAINTS`; brief §Target sponsor track(s) |
| D2 | Which login? | `Pi.authenticate(['username','in_app_notifications'])` → backend `GET /v2/me`; no third-party/email login | brief §Feasibility notes (E3); judge §3.2 |
| D3 | Is there a payment rail? | **No.** No U2A/A2U, escrow, pay-to-open, developer-held funds, subscriptions, or optional tip | kickoff out-of-scope; judge §3.3; brief §Our answer §3 |
| D4 | Which durable store? | **MongoDB** — official `mongodb` Node driver; local/Atlas M0; `mongodb-memory-server` for isolated tests | architect question, user answer 2026-11-28 |
| D5 | Public HTTPS URL for Pi Browser + demo? | **Free PaaS deploy** (Vercel-style free Node/Next hosting) with MongoDB Atlas M0; both self-serve, no approval, $0 | architect question, user answer 2026-11-28 |
| D6 | Canonical repo handling? | **Local only until access is fixed** — do not push; user creates/grants `orjinameh/pi-shoreline` before orchestrator handoff | architect question, user answer 2026-11-28 |
| D7 | Approval mode | Brief + kickoff treated as locked design approval; spec + plans + manifest + submission draft produced in one pass | architect question, user answer 2026-11-28 |
| D8 | How is the sender's return detected? | Polling `GET /api/bottles/:id/state` is the deterministic path; Notification Center `subroute` is best-effort and retryable — never a fabricated animation | brief §Feasibility notes; judge §3.4; AC-D5 |
| D9 | How is a recipient addressed without a Pi contacts API? | Compose accepts the recipient's **Pi uid** (verified format) and also offers `Pi.openShareDialog` with a `/bottle/<id>` link. Reply identity comes from the replier's own verified `/v2/me`, never from the typed uid | derived from E3 primitives; no contacts API in brief |
| D10 | What can a guest see? | The shoreline scene and a public bottle count only — no private note text, uid or username — then a sign-in CTA at the action | brief §Must-have demo features 1 (PiNet E3) |
| D11 | How is the repeat loop represented? | A reply marks the original `replied` and atomically creates a **new** bottle back to the original sender with `replyToId` set; the new bottle can be replied to again | judge §3.1; brief §Must-have demo features 2 |
| D12 | Motion library | `framer-motion` (MIT, free) for spring + `pathLength`; SVG/CSS only, no WebGL | brief §Design & Motion 6; kickoff out-of-scope |

## 3. Problem, solution, differentiation

**Relatable problem (AC-D1, E1 discounted):** A tired judge drops something funny into a chat and an hour later nobody replies — the small personal moment disappears into the scroll and leaves no proof it landed.

**Solution:** Pi Shoreline is a durable 1:1 reply bottle owned by verified Pioneers. Guests browse the shore; Pi Sign-in turns a note into a persistent bottle addressed to one Pioneer; a real, identity-verified reply springs that bottle back to the sender as wet-ink writing from a real human.

**Differentiation (judge §2–4):** Bottled/Shorebound own stranger-serendipity bottles; ours is a chosen-friend object whose meaningful event is an identity-attested reply by a real Pioneer, held in a persistent shoreline inbox. Wins on Mainnet-listing alignment, UI/UX depth and long-term Mainnet utility; ties on utility, technical completeness and uniqueness. No payment rail by design — that is the binding condition that separates V-009 from the killed Y-003/Y-004 variants.

## 4. Architecture and subsystem decomposition

**Decomposition gate:** this is four independent subsystems. Each gets its own plan; the plans are independently testable and share only the contracts in §6.

1. **foundation** — scaffold, config, Pi-platform adapter (sandbox + mock), MongoDB/Mock repository, session store, test harness. Produces a runnable app with `/api/health` and seedable fixtures.
2. **domain-and-api** — pure bottle domain transitions, session/auth enforcement, route handlers for send/open/reply/inbox/state/notification-retry. Produces a complete server-side record and repeat loop.
3. **shore-and-motion** — guest shore, compose/sent, inbox/empty, recipient open/reply, sender-return money shot, accessibility fallback, performance/offline checks. Produces the demo-able UI and AC-D1…AC-D5.
4. **ship-and-handoff** — privacy policy, deploy config, human-gated provisioning/deploy/submission checks, schema-locked README. Produces a submission-ready, paste-and-click repo.

**Data flow (happy path):**

```
Guest sees / (public shore + count) → Pi.authenticate → POST /api/auth/verify
  → backend GET /v2/me (Bearer access token) → PiIdentity → session cookie
Sender: POST /api/bottles {note, recipientUid} → repository.insert(status:'sent')
  → best-effort notify(recipientUid, subroute:'/bottle/<id>') → pending tile
Recipient: opens /bottle/<id> (deep link or share link) → POST .../open (status:'opened')
  → POST .../reply {text} → verify replier identity → atomic attachReply + insert(new bottle)
  → best-effort notify(original sender, subroute:'/shore?replied=<id>')
Sender: /shore polls GET /api/bottles/<id>/state → status:'replied' → money shot unfurl
  → replied shelf keeps the durable two-sided record → sender can reply again (new bottle)
```

**Error handling:** all API errors are `{ error: string, code: string }` with explicit codes (`unauthenticated`, `forbidden`, `invalid_input`, `not_found`, `conflict`, `notify_failed`, `upstream_unavailable`). Notification failure never fails a send/reply: it is surfaced as a retryable inline state with `POST /api/bottles/:id/notify-retry`. Upstream `/v2/me` failure returns `upstream_unavailable` and never creates a record. Ownership is enforced server-side on every open/reply/detail/state request by comparing the session uid with `recipientUid`/`senderUid`.

## 5. Functional requirements

| ID | Requirement | Plan task |
|---|---|---|
| FR-1 | Guest shore renders before auth; no private data leaks to guests | shore-and-motion 3.1 |
| FR-2 | Pi Sign-in only; backend `/v2/me` verification on session creation; httpOnly session cookie | domain-and-api 2.1 |
| FR-3 | Send a bottle to one Pi uid; share-dialog link as discovery fallback | domain-and-api 2.3, shore-and-motion 3.2 |
| FR-4 | Persistent server-side two-sided record with sent / received / replied inbox | foundation 1.3, domain-and-api 2.2 |
| FR-5 | Recipient open marks status `opened` with timestamp; owner-only | domain-and-api 2.3 |
| FR-6 | Reply verifies replier identity, marks original `replied`, atomically creates a new bottle with `replyToId` | domain-and-api 2.4 |
| FR-7 | Sender return detected by polling; notification is best-effort with retry state | domain-and-api 2.5 |
| FR-8 | Compose → sent (pending), empty inbox, recipient reply, sender return, pending/error states all reachable | shore-and-motion 3.1–3.3 |
| FR-9 | Signature motion set piece per §7 | shore-and-motion 3.4 |
| FR-10 | Reduced-motion, keyboard and non-colour states per §7 | shore-and-motion 3.5 |
| FR-11 | Motion animates transform/opacity/pathLength only; offline mock fixtures | shore-and-motion 3.6 |
| FR-12 | Privacy policy, PiNet/CSP config, preview images, README, submission draft | ship-and-handoff 4.1–4.6 |

## 6. Canonical contracts (paste verbatim into tasks — literal string equality)

Every `Requires:` entry in a plan must match its provider's `Provides:` entry **character-for-character**. These strings are the canonical source.

```ts
type PiMode = 'sandbox' | 'mock';
interface AppConfig { piMode: PiMode; mongoUri: string; piApiKey?: string; piBaseUrl: string; port: number }
function loadConfig(env: NodeJS.ProcessEnv): AppConfig

interface PiIdentity { uid: string; username: string }
interface NotifyInput { userUid: string; title: string; body: string; subroute: string }
interface NotifyResult { delivered: boolean; error?: string }
interface PiPlatform {
  verifyAccessToken(accessToken: string): Promise<PiIdentity>;
  notify(input: NotifyInput): Promise<NotifyResult>;
}
function createRealPiPlatform(config: AppConfig): PiPlatform
function createMockPiPlatform(): PiPlatform

type BottleStatus = 'sent' | 'opened' | 'replied';
interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }
interface BottleRecord {
  id: string; senderUid: string; senderUsername: string; recipientUid: string;
  note: string; status: BottleStatus; createdAt: string; openedAt: string | null;
  reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null;
}
interface NewBottleInput { senderUid: string; senderUsername: string; recipientUid: string; note: string; replyToId?: string | null }
interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }
interface BottleRepository {
  insert(input: NewBottleInput): Promise<BottleRecord>;
  findById(id: string): Promise<BottleRecord | null>;
  listForUser(uid: string): Promise<BottleRecord[]>;
  markOpened(id: string, at: string): Promise<BottleRecord | null>;
  attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>;
  findState(id: string): Promise<BottleState | null>;
}
function createMongoRepository(uri: string): Promise<BottleRepository>
function createMockRepository(seed: BottleRecord[]): BottleRepository

interface SessionRecord { token: string; uid: string; username: string; expiresAt: string }
interface SessionStore {
  create(identity: PiIdentity): Promise<SessionRecord>;
  get(token: string): Promise<SessionRecord | null>;
}
function createMongoSessionStore(uri: string): Promise<SessionStore>
function createMockSessionStore(): SessionStore

function createBottle(input: NewBottleInput, now: () => string): BottleRecord
function assertCanOpen(bottle: BottleRecord, uid: string): void
function assertCanReply(bottle: BottleRecord, uid: string): void
function openBottle(bottle: BottleRecord, at: string): BottleRecord
function replyToBottle(bottle: BottleRecord, input: { text: string; authorUid: string; authorUsername: string; at: string; replyBottleId: string }): { original: BottleRecord; replyBottle: BottleRecord }
function buildInbox(bottles: BottleRecord[], uid: string): { sent: BottleRecord[]; received: BottleRecord[]; replied: BottleRecord[] }

interface ReplyBottleProps { id: string; status: BottleStatus; note: string; reply: BottleReply | null; href?: string; autoPlay?: boolean }
function ReplyBottle(props: ReplyBottleProps): JSX.Element
const MOTION: { durationMs: 1200; spring: { type: 'spring'; stiffness: 180; damping: 18 }; inkEase: [0.22, 1, 0.36, 1]; reducedMs: 200 }
```

**DOM hooks (stable for tests):** `data-state` on the tile is exactly `sent|opened|replied`; `data-testid="reply-bottle"`, `"wet-ink"`, `"cork"`, `"verified-username"`, `"notify-retry"`; every tile is a focusable `<button>`/link with a text state label (icon + text, never colour alone).

## 7. Design & Motion (MUST — not polish; transcribed from the brief)

1. **Relatable problem (AC-D1):** one-sentence, repeated moment, person-first; no jargon — §3.
2. **Signature motion set piece — *the bottle comes back* (AC-D2):** Trigger = recipient taps Reply and the backend persists the reply against the authenticated sender's Pi uid. Sequence = sender's shoreline tile tilts → cork lifts → wet-ink reply unfurls along an SVG path from the bottle mouth → bottle springs upright onto the "replied" shelf. Easing = spring stiffness ~180 / damping ~18 for landing, cubic-bezier ease-out for the ink path. End state = deterministic `data-state="replied"` tile showing verified Pi username and reply text. Technique = SVG `pathLength` morph + spring transform. Duration = 1.2 s (target < 1.5 s), landing inside a ~15 s money shot. The motion *is* the proof-of-delivery.
3. **Interaction depth (AC-D3):** five states/views — (a) guest shore browse before auth; (b) empty inbox / first bottle; (c) composing → sent (pending open); (d) recipient open → reply (two-sided record); (e) sender return / replied shelf — plus pending and error states for notification delivery. Real route/state changes backed by the server record.
4. **Feedback/micro-interactions:** Pi Sign-in scale-spring locks the bottle; opening pops the cork; Reply starts the ink sequence; Resent highlights the newest bottle; notification failure shows a retryable inline state. Every action has a visible completion.
5. **Accessibility/fallback (AC-D4):** `prefers-reduced-motion` collapses to a 200 ms crossfade with reply text and verified username fully present; keyboard focus reaches every bottle and Reply/Return controls; state never signalled by colour alone.
6. **Performance/sandbox (AC-D5):** animate `transform`/`opacity` and SVG path length, target 60 fps; offline/mock fixtures drive the animation in CI; two real sandbox Pi accounts in the video; no paid API, no live external service for the motion, no WebGL.

**Unverified live paths (named, never faked):** real Pi Sign-in and Notification Center delivery depend on builder-created sandbox accounts and a registered development URL; if notification is flaky, polling surfaces the same real reply state.

## 8. Out of scope (locked)

No payment rail of any kind; no chain/multi-hop relay, provenance ribbon, courier/token pot or collectible economics; no paywall, streak, habit, focus, seal, stamp-card or savings mechanic; no third-party/email login; no WebGL; no external approvals or paid resources; no developer KYC or mainnet listing submission on the demo's critical path.

## 9. Test strategy

- **Unit (Vitest):** config parsing, domain transitions/ownership, repository behaviour against `mongodb-memory-server`, Pi adapter verification/notification, session store.
- **E2E (Playwright):** guest shore, compose/sent, empty inbox, open/reply, money shot DOM timeline (`data-state` within 1.2 s), reduced motion, keyboard path, performance property check, privacy page.
- **Fixtures:** `tests/fixtures/bottles.json` seeds all five states; CI runs with `PI_MODE=mock` and blocks external domains. Real Pi paths are exercised only by the two-account human-gated rehearsal, never by CI fakes.
- **One gate per task**; gate is the contract. Commit scope is exactly the task's `Files:` list.

## 10. Definition of done

All six judging criteria addressed by FR-1…FR-12; AC-D1…AC-D5 each asserted by a named gate; demo money shot reproducible with two real sandbox accounts; ≤3-minute video link recorded in the submission draft via Step 2.5; spec/plans/manifest/submission draft committed to the canonical repo once repo access is restored.
