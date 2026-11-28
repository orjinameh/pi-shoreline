<!-- demo-script-schema: v1 -->
# Pi Shoreline — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Pi Shoreline |
| Event | Pi Next Hackathon — https://minepi.com/pi-next/ |
| Target length | 2:50 (≤ 3:00 hard limit) |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Kokoro (local default; Python pin currently blocked — see §2 row 6) |
| Music | off |
| Wallet on camera | N/A — Pi app has no wallet or payment rail |
| Upload target | unlisted YouTube — account name TBD; upload consent not granted |
| Schema | v1 |

## 1 — Story & time budget

Prove: two genuine sandbox Pioneers complete a real Pi-authenticated exchange; the recipient's verified reply springs the sender's bottle back with wet-ink writing and persists on the replied shelf inside one 15-second on-screen sequence.

Money shot: scene S5.

Source note: the project repo has no `event.md`. Criteria below are quoted verbatim from the locked brief's published-criteria section (E3, https://minepi.com/pi-next/, retrieved 2026-11-28). The event page published **no weights**; to avoid inventing official weights, the weight column says so and the seconds column is an equal editorial allocation with a two-second remainder. The ≤15-second money shot is a locked constraint, not a weighting claim.

| criterion | weight | seconds |
|---|---|---|
| Alignment with the Mainnet Listing Guidelines. | not published (E3) | 30 |
| Pi utility and alignment with overall community and ecosystem needs. | not published (E3) | 28 |
| Technical completeness and innovation. | not published (E3) | 28 |
| UI/UX, accessibility, and ease of navigation. | not published (E3) | 28 |
| Long-term utility on the Pi Mainnet blockchain. | not published (E3) | 28 |
| Uniqueness and distinctive use cases. | not published (E3) | 28 |

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running — `npm run dev` in `/workspaces/pi-shoreline`; fallback live URL https://pi-shoreline.vercel.app | `/`, `/compose`, `/shore`, `/privacy`, and `/api/health` all respond; health shows `dependenciesReady: true` | |
| 2 | Demo data — two distinct, genuine Pi sandbox accounts (sender + recipient), Developer Web Console registration for the live URL, one real bottle id; fixtures are CI-only | Both accounts sign in inside Pi Browser; sender composes; recipient opens and replies; `GET /api/bottles/:id/state` returns `replied`; no uid, username, token or email recorded in the repo | |
| 3 | Wallet state — N/A; Pi app has no wallet, payment rail or burner address | Shot list has no wallet verbs; no wallet extension or network switch appears on camera | |
| 4 | Browser hygiene — two clean Pi Browser profiles (sender/recipient), 1920×1080 viewport, 100% zoom, no bookmarks bar, no stray popups, no stored tokens outside Pi Browser | Fresh profiles open directly to the registered origin; no autocomplete or saved-credential overlays; Pi Browser injects `window.Pi` | |
| 5 | Desktop hygiene — do-not-disturb on, desktop notifications off except Pi Browser in-app notification needed for S5; no `.env`, terminal, token or secret on screen; monitor arrangement noted | Visual sweep of the capture region before each take; no secret visible in any frame | |
| 6 | Capture toolchain — currently RED in `docs/tollgate/2026-11-28-tollgate.md`: no browser MCP (row 5), no ffmpeg ≥8.1/`gfxcapture` (row 10), only Python 3.14.2 for Kokoro (row 11) | Do not re-probe here. Recording stays blocked until rows 5/10/11 are green or the user explicitly approves a fallback driver/voice | |
| 7 | Assets — title card "A reply worth waiting for"; logo `public/logo.svg`; outro repo URL https://github.com/orjinameh/pi-shoreline; previews in `docs/gates/previews/`; privacy URL https://pi-shoreline.vercel.app/privacy; music off | All local paths exist; no music file needed; publish copy in §7 approved with this script | |

## 3 — Shot list

| id | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|
| S1 | 20 | `/` cold open — problem sentence over the public shore; title card resolves into the shoreline | S1 "Picture this. You…" | screencast | — | Final frame shows public shore + problem sentence; no private note text, uid or username | 3 | |
| S2 | 24 | `/` guest browse — public bottle count, return-loop drawing, sign-in CTA only at the action | S2 "Before anyone signs…" | screencast | — | Guest DOM has count only; no private fields; PiNet guest state visible before auth | 3 | |
| S3 | 28 | Pi Browser sender profile — Pi Sign-in, `Pi.authenticate` with username + notification scopes, `/v2/me` verification, bottle locks | S3 "Sign-in is Pi…" | gfxcapture | — | Session exists only after `/v2/me` success; verified username visible; no token in DOM or logs | 3 | |
| S4 | 22 | `/compose` — note to one Pi uid, pending "sent" tile, best-effort Notification Center subroute | S4 "Now the sender…" | gfxcapture | — | POST `/api/bottles` returns 201; state `sent`; note absent from guest view; notify failure is non-blocking | 3 | |
| S5 | 15 | Two Pi Browser profiles in one captured region — recipient deep link → open → verified Reply → sender tile tilts, cork lifts, wet ink unfurls, spring onto replied shelf | S5 "Here is the…" | gfxcapture | — | Two distinct sandbox accounts; `/state` returns `replied`; `data-state="replied"` within 1.2 s; username + reply text visible; whole scene ≤15 s | 3 | |
| S6 | 28 | `/shore` — replied shelf, new bottle back to sender with `replyToId`, repeat-reply affordance | S6 "The reply does…" | gfxcapture | — | New bottle record exists with `replyToId` = original id; both sides visible; repeat reply is possible | 3 | |
| S7 | 23 | `/shore` reduced-motion run + keyboard focus pass; `/privacy` and `/api/health` proof frames | S7 "Accessibility is part…" | screencast | — | 200 ms crossfade preserves username + text; focus ring visible; no WebGL; privacy route reachable | 3 | |
| S8 | 10 | Outro card over repo URL — track line, "A real reply brings it home" | S8 "Pi Shoreline: a…" | screencast | — | Final frame shows repo URL + event line; no credential or uid; total video ≤3:00 | 3 | |

## 4 — Narration script

**S1** — Picture this. You drop a small joke into a chat, and an hour later, nobody has answered. The moment is gone, buried under newer messages. Pi Shoreline keeps that small moment on a shoreline, until one verified Pioneer actually replies. Then the bottle comes back.
words: 45 · planned: 20s @ ~2.4 w/s · tone: warm, person-first, no jargon · gloss: Pi → "pie"; Pi Shoreline → "pie SHORE-line"; Pioneer → "pie-uh-NEER"

**S2** — Before anyone signs in, the shore is public. You can see the bottles and the count, but no private notes, names, or Pi uid. That is the PiNet rule: guests browse first, and the auth boundary sits exactly at the action. The scene is drawn in SVG, with a return loop that hints at what happens next.
words: 57 · planned: 24s @ ~2.4 w/s · tone: clear, rule-first · gloss: Pi → "pie"; uid → "you-id"; PiNet → "pie-net"; SVG → "ess-vee-gee"

**S3** — Sign-in is Pi only. In Pi Browser, Pi dot authenticate asks for the username and notification scopes. The access token goes to our backend, which verifies it with Pi Platform get v two me. No email, no third-party login. When verification succeeds, the bottle locks in place and the session is ready to act. Only a verified Pioneer can send or reply.
words: 62 · planned: 28s @ ~2.4 w/s · tone: precise, trust-first · gloss: Pi → "pie"; Pi Browser → "pie BROWSER"; authenticate → "aw-TEN-tih-kate"; `/v2/me` → "get v two me"

**S4** — Now the sender writes a note and addresses one recipient by Pi uid. The bottle enters a pending sent state. Our server sends a best-effort Notification Center deep link carrying the bottle id; if that notification is late, polling still reveals the truth. The note itself stays server-side, never public.
words: 50 · planned: 22s @ ~2.4 w/s · tone: matter-of-fact, honest about best-effort · gloss: Pi → "pie"; uid → "you-id"; subroute → "sub-route"; polling → "POH-ling"

**S5** — Here is the proof. In one real sandbox exchange, the recipient opens the bottle and replies as a verified Pioneer. The sender's tile tilts, the cork lifts, wet ink unfurls, and the bottle springs home with the username. Fifteen seconds; no fake state.
words: 43 · planned: 15s @ ~2.4 w/s · tone: restrained, let the motion land · gloss: sandbox → "SAND-box"; unfurls → "un-FURLZ"; `data-state` → "data state"

**S6** — The reply does not vanish after the animation. It marks the original bottle replied and creates a new bottle back to the sender, with the reply-to id preserving the history. The replied shelf shows both sides over time, so this is a repeat loop, not a one-shot flourish. Either Pioneer can reply again, from real accounts.
words: 56 · planned: 28s @ ~2.4 w/s · tone: steady, product-not-animation · gloss: reply-to → "reply-to"; Pioneer → "pie-uh-NEER"; one-shot → "wun-SHOT"

**S7** — Accessibility is part of the build, not an afterthought. With reduced motion, the same reply collapses to a two-hundred millisecond crossfade, and the username and text stay fully present. Keyboard focus reaches every tile. State is shown with words and icons, never color alone. The motion uses SVG path length, transform, and opacity; no WebGL.
words: 55 · planned: 23s @ ~2.4 w/s · tone: confident, inclusive · gloss: reduced motion → "re-DOOST MOH-shun"; crossfade → "CROSS-fade"; SVG → "ess-vee-gee"; WebGL → "web G-L"

**S8** — Pi Shoreline: a durable bottle for chosen friends. Built for Pi Next Hackathon. Source, privacy policy, and previews are public. A real reply brings it home.
words: 26 · planned: 10s @ ~2.4 w/s · tone: quiet close · gloss: Pi → "pie"; Pi Shoreline → "pie SHORE-line"; Hackathon → "HAK-uh-thon"

## 5 — Assembly plan

Order: title card → S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8 → outro. The title card is folded into S1's first seconds and the outro into S8's last seconds, so scene seconds include them and the total stays 2:50. Transitions: hard cuts only; no cross-scene dissolve. S5 keeps its in-scene 1.2 s spring and SVG wet-ink unfurl untouched. Captions: on, word-timed, high-contrast lower-third, one phrase at a time, 48 px equivalent at 1080p. Music: off. Loudness: −14 LUFS. Export: 1080p h264. Mechanics, pins, and the audio-first `computeDuration()` path: `references/demo-stack.md` in the kit checkout; never restate versions here.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | | | |
| text legible at 1080p | | | |
| captions present + synced | | | |
| no capture yellow border | | | |
| no secret / no address that shouldn't be on screen | | | |
| per-scene duration within budget | | | |
| total duration within ±10% | | | |
| audio present, loudness sane | | | |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | unlisted YouTube — account name TBD; no credential; upload consent not granted |
| Title | Pi Shoreline — A Real Pi-Authenticated Reply Bottle |
| Description | Pi Shoreline keeps a personal note between two verified Pioneers. Two real sandbox accounts show the full loop: guest shore, Pi Sign-in, compose, recipient reply, and the sender's wet-ink bottle return. Built for Pi Next Hackathon with Pi Authentication, PiNet guest browsing and best-effort Notification Center deep links. No payment rail; no fake state. Source: https://github.com/orjinameh/pi-shoreline · Live demo: https://pi-shoreline.vercel.app · Developer Web Console registration pending (see §2). Music attribution: none — no music bed; narration is original. |
| Tags | Pi Network, Pi Next Hackathon, Pi App, Pi Browser, Pi Authentication, PiNet, Pi Shoreline, sandbox, demo |
| Visibility | unlisted |
| URL | TBD |
| Verified logged-out | TBD |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-11-28 | scripted | demo-studio |
