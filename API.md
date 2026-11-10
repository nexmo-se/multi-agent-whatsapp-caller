# API reference

All application API routes are served by the Express server. Browser routes use the signed `waba_auth` HttpOnly cookie. Webhook routes are public so Vonage can reach them.

## Authentication

- `POST /api/auth/dashboard` `{ "password": "..." }`
- `POST /api/auth/agent` `{ "agentName": "testagent", "password": "..." }` creates the Vonage user idempotently and returns a Client SDK JWT.

## Agent routes

The authenticated agent must match `:agentName` in the URL.

- `GET /api/agents/:agentName/customers`
- `DELETE /api/agents/:agentName/customers`
- `POST /api/agents/:agentName/customers` `{ "phoneNumber": "6591234567" }`
- `POST /api/agents/:agentName/customers/upload` multipart field `file`
- `POST /api/agents/:agentName/customers/:number/permission`
- `POST /api/agents/:agentName/calls/direct`
- `POST /api/agents/:agentName/calls/:callId/failed`
- `POST /api/agents/:agentName/trigger` optionally includes the current UI list; the backend always reloads persisted approved customers.
- `POST /api/agents/:agentName/stop`
- `GET /api/agents/:agentName/job`
- `POST /api/agents/auth/logout`

A second active sequential job for the same agent returns `409 Conflict`. Jobs for other agents are independent.

## Dashboard routes

- `GET /api/dashboard/calls?page=1&pageSize=10`
- `POST /api/dashboard/clear` clears application-owned Cloud Runtime State data and never deletes Vonage users.
- `GET /api/dashboard/recordings/:id/download`
- `GET /api/dashboard/transcriptions/:id/download`
- `POST /api/dashboard/auth/logout`

The download endpoints authenticate to Vonage on the server and stream the protected resource. Vonage URLs and credentials never reach React.

## Vonage webhooks

- `POST|GET /answer`
- `POST /event`
- `POST /recordings`
- `POST /call-event/:agentName`

Configure the Vonage Application Voice answer/event callbacks and Messages inbound callback to the deployed Cloud Runtime URL. `vcr.yml` enables the `voice` and `messages-v1` capabilities so Cloud Runtime can manage application callback wiring.
