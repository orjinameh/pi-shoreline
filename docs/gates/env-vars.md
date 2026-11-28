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

A sanitized boot diagnostic is served by the `/api/health` route. It reports modes,
schemes and boot errors only; connection strings and credential values are redacted.
