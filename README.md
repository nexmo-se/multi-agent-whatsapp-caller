# ABC multi-agent WhatsApp calling

A React + Node.js/Express multi-agent outbound calling application for Vonage Cloud Runtime. The browser contains the dashboard and agent workspaces; the backend owns credentials, authorization, Vonage webhooks, call sequencing, and Cloud Runtime persistence.

## Important integration note

This implementation uses the Vonage Client SDK `serverCall` flow for direct calls and a Voice API call with a WhatsApp endpoint (`type: "whatsapp"`) for sequential calls. The Vonage account must have WhatsApp Calling enabled for the WABA sender configured in `WHATSAPP_FROM`. The public Voice API NCCO documentation has historically documented `app` and `phone` endpoints, while Vonage's current WhatsApp product supports business calling. If the account has not been provisioned for WhatsApp Calling, Vonage will reject the call and the application records the failure rather than silently falling back to PSTN.

Permission requests use the Messages API v1 WhatsApp interactive-message format with exactly two reply buttons: Allow and Deny. Calls never use PSTN endpoints.

## Project layout

- `frontend/`: React/Vite JavaScript application, plain CSS, dashboard and agent pages.
- `backend/`: Express routes, Cloud Runtime State repository, Vonage API integration, webhooks, sequential state machine, and tests.
- `vcr.yml`: Vonage Cloud Runtime Node.js 22 deployment/debug manifest.
- `build.sh`: Cloud Runtime build command. The Express server serves `frontend/dist` in production.
- `API.md`: REST and webhook reference.

## Configuration

Copy `.env.example` to `.env` for local configuration only. Do not commit `.env`, keys, JWTs, or API secrets.

Required values are:

- `VONAGE_APPLICATION_ID` and `VONAGE_PRIVATE_KEY`, injected by Cloud Runtime when connected to an application.
- `WHATSAPP_FROM`, the provisioned WhatsApp business sender.
- `DASHBOARD_PASSWORD`, `AGENT_PASSWORD`, and a long random `SESSION_SECRET`.
- `PUBLIC_BASE_URL` when VCR does not expose `VCR_INSTANCE_PUBLIC_URL` automatically. It must be an HTTPS URL reachable by Vonage.

The server binds to `0.0.0.0` and uses `VCR_PORT`, as required by Cloud Runtime. It does not use a local database or local persistence fallback. VCR debug supplies the State Provider for development/testing.

## Install and test

```sh
npm install
npm test
npm run build
```

Run the application with Cloud Runtime debug mode so the State Provider and Vonage callbacks are available:

```sh
vcr debug
```

The server is also started by the Cloud Runtime entrypoint:

```sh
node backend/src/server.js
```

For a frontend-only development server, use `npm run dev --workspace frontend`; API/webhook functionality still requires a VCR debug runtime.

## Cloud Runtime deployment

1. Create or configure a Vonage Application with Voice, Messages v1, and WhatsApp Calling/WABA access.
2. Store the secrets named in `.env.example` with the Cloud Runtime CLI.
3. Set the `application-id` in `vcr.yml` to the application used for callbacks. Cloud Runtime supplies the application private key.
4. Deploy with the Vonage Cloud Runtime CLI using `vcr.yml`.
5. Confirm the Voice answer/event, Messages inbound, and recording/transcription callbacks point to the deployed URL. Cloud Runtime capability wiring normally handles these application callback routes.

Cloud Runtime State stores customers, jobs, calls, recordings, transcription metadata, and webhook idempotency markers. Recording/transcription bytes are never stored in Asset Provider; only protected Vonage URLs and metadata are stored.

## Credentials for the demo

Defaults shown in `.env.example` are `dashboard-1234` and `agent-1234`. Change them for a real deployment.
