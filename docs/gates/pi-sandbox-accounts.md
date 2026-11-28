# Pi sandbox registration

Status: documentation prep only. The two real sandbox accounts and the Developer Web Console registration are human actions (gate 2) and have not been executed in this session. No identity values or credentials are stored in this repository.

## Accounts

| Role | What the human must do | Repo state |
|---|---|---|
| Sender Pioneer | Create or use a genuine Pi sandbox account in Pi Browser; sign in to Pi Shoreline; compose a note. | No uid, username, token or email recorded. |
| Recipient Pioneer | Create or use a second genuine Pi sandbox account; open the deep-linked bottle; reply. | No uid, username, token or email recorded. |

Both accounts must be distinct, identity-verified sandbox Pioneers. A single account or mocked sign-in is not acceptable for the money shot. The backend verifies each access token with Pi Platform `GET /v2/me`; no token is logged or committed.

## Development URL

Pending human registration in the Developer Web Console:

- Live demo URL: https://pi-shoreline.vercel.app
- Privacy policy: https://pi-shoreline.vercel.app/privacy
- Pi Browser sign-in path: https://pi-shoreline.vercel.app/

The registered URL must match the deployed origin exactly. Pi Browser is required; outside Pi Browser the SDK silently no-ops. Notification Center deep links should carry the bottle id in `subroute` and are best-effort only.

Prep gate: `npm run check:registration` PASS. Human gate 2 remains pending.
