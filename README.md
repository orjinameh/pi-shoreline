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
