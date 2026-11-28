# Pi Next Hackathon — submission draft (pre-filled)

> Paste-ready draft for the Developer Web Console → Hackathon tab. Every field the event requires is answered from the locked brief and spec. Lines beginning `TBD-post-build:` are named build outputs the post-build seats resolve (demo-studio fills the video URL; gate-concierge closing pass resolves the rest) — nothing else is deferred.

## Registration

- **Event:** Pi Next Hackathon — https://minepi.com/pi-next/
- **Track / bounty:** Pi App via Developer Web Console (Recommended). Not SoloHost.
- **Registrants:** all team members register in the Developer Web Console → Hackathon tab; one member submits.
- **Team:** solo builder (orjinameh) + autonomous multi-agent build system.
- **Deadline:** 2027-01-05 23:59 PT / 2027-01-06 07:59 UTC.

## Form fields

**Project name (English):** Pi Shoreline

**One-liner (≤140 chars):** A durable 1:1 reply bottle for verified Pioneers — a real Pi-authenticated reply springs it back with wet-ink writing.

**Description (English):**
Pi Shoreline turns a personal note into a persistent bottle between two verified Pioneers. Guests browse the shoreline before signing in (PiNet guest rule). Pi Sign-in is the only login: `Pi.authenticate` issues an access token that the backend verifies with Pi Platform `GET /v2/me`, and only a verified Pi identity can send, open or reply. A reply marks the original bottle `replied` and creates a new bottle back to the sender, preserving a two-sided sent / received / replied history — the repeat loop, not a one-shot animation. When the sender returns, polling (with best-effort Notification Center deep links) surfaces the real reply state: the shoreline tile tilts, the cork lifts, wet-ink writing unfurls along an SVG path from a real verified Pioneer, and the bottle springs onto the replied shelf in 1.2 seconds. Reduced-motion users get a 200 ms crossfade with all information intact. The v1 ships no payment rail — no pay-to-open, escrow, tips or developer-held funds — so Pi-only transactions are satisfied and Pi Authentication carries the entire experience.

**Target users:** Pioneers who want a small, personal moment to reach one chosen friend and leave a durable object worth returning to — instead of a message buried in a busy chat.

**Problem / need:** A personal note dropped in chat gets buried; the sender never learns it landed and the recipient keeps no object worth returning to.

**Feature walkthrough (for the video):**
1. Guest shore renders before auth; public bottle count only, no private data.
2. Pi Sign-in locks the bottle with a short scale spring; backend verifies `/v2/me`.
3. Compose a note for one Pi uid (share-dialog link as discovery fallback); bottle enters pending state.
4. Recipient opens the deep-linked bottle; cork pops; taps Reply; a new bottle is created back to the sender.
5. Sender returns: polling detects the real reply; tile tilts → cork lifts → wet-ink unfurl → spring onto replied shelf; verified Pi username appears; the exchange is stored on the replied shelf and can be replied to again.

**How Pi is part of the experience:** Pi Authentication is both the only login and the content of the interaction — the reply is meaningful because it comes from an identity-verified Pioneer. PiNet guest browsing, Pi Notification Center deep links (`subroute` carrying the bottle id) and `Pi.openShareDialog` are used; no third-party login, no payments in v1.

**Tech stack:** TypeScript strict / ESM, Node ≥ 20, Next.js App Router + Node backend, MongoDB (official driver), `framer-motion` + SVG for motion, Vitest + Playwright for gates; sandbox mode throughout.

**Compliance deliverables:**
- English name: Pi Shoreline (above).
- Pi-guideline logo: `TBD-post-build:Pi-compliant logo asset`
- Accurate English description: above.
- Preview images of the interface: `TBD-post-build:preview image URLs`
- Privacy policy: `TBD-post-build:privacy policy URL` (page ships at `/privacy`; see spec FR-12)
- PiNet integration: guest shore renders before auth; development URL registered in Developer Web Console; CSP `frame-ancestors 'self' https://*.pinet.com https://*.minepi.com`, no `X-Frame-Options`, `connect-src` includes `https://socialchain.app`.

**Demo video:** publicly posted (YouTube or equivalent), ≤ 3 minutes, covering what the app does, feature walkthrough, target user, problem/need and Pi Sign-in integration; link in submission form.
- `TBD-post-build:public demo video URL`
- `TBD-post-build:live demo URL`
- `TBD-post-build:public repository URL`

**Submission:** one registered team member submits in the Developer Web Console before the deadline; no mainnet listing submission, KYC or external approval is on the critical path.
