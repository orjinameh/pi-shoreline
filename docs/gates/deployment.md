# Deployment record

## Live URL

- App: https://pi-shoreline.vercel.app
- Privacy policy: https://pi-shoreline.vercel.app/privacy
- Logo: https://pi-shoreline.vercel.app/logo.svg
- Public repo: https://github.com/orjinameh/pi-shoreline
- Preview images captured from the live app on 2026-11-28:
  - Guest shore (desktop): https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/guest-shore-desktop.png
  - Guest shore (mobile): https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/guest-shore-mobile.png
  - Privacy policy: https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/privacy.png
  - Compose + pending tile (mock data): https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/compose-pending-mock.png
  - Inbox (mock data): https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/inbox-mock.png
  - Reply bottle / money-shot UI (mock data): https://raw.githubusercontent.com/orjinameh/pi-shoreline/main/docs/gates/previews/reply-bottle-mock.png

Mock-data captures carry a visible `MOCK DATA PREVIEW` badge. They show interface state only; the real identity-verified money shot still requires two genuine sandbox Pi accounts (gate 2).
- Deployed commit: `7c93d6d`
- Provider: Vercel, production deployment from `main`.

Verified 2026-11-28 after pushing `7c93d6d`:

- `GET /` serves the new editorial shore (`shore-dock` present in server-rendered HTML).
- `GET /api/health` reports boot healthy: sandbox mode, no config or boot error, `mongodb+srv` URI scheme, `piApiKeySet: false`, `dependenciesReady: true`.
- `POST /api/auth/verify` with a fake token returns 502 `upstream_unavailable` with a sanitized body; no token is echoed.
- Local checks before push: typecheck PASS, unit 61/61, Playwright 13/13, production build PASS.

## Environment variables

Set in the Vercel project UI only; values are never stored in this repository:

- `PI_MODE` — `sandbox`.
- `MONGODB_URI` — MongoDB Atlas M0 connection string (`mongodb+srv` scheme confirmed by health probe); value held only in Vercel.
- `PI_BASE_URL` — `https://api.minepi.com`.
- `PORT` — provider-managed.
- `PRIVACY_CONTACT_EMAIL` — user-supplied contact address; value held only in Vercel.
- `PI_API_KEY` — not set; health probe reports `piApiKeySet: false`. Notification Center delivery is blocked until the user sets this in Vercel.

No secret values, bearer tokens or account identifiers are recorded here. Preview image URLs and the public demo video URL remain pending gates 7 and 8.
