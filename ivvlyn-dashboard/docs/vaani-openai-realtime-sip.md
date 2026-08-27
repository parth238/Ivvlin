# Vaani Voice — OpenAI Realtime SIP launch

This gateway accepts an OpenAI `realtime.call.incoming` webhook, verifies its signature, loads **one** tenant/project/lead context, and accepts the SIP call using `gpt-realtime-2.1`.

## Required environment variables

```bash
OPENAI_API_KEY=...
OPENAI_WEBHOOK_SECRET=whsec_...
# Optional: an OpenAI custom voice created from the speaker's consented recording.
OPENAI_VAANI_VOICE_ID=voice_...
```

## One-time provider configuration

1. Deploy this app and register `https://<your-domain>/api/webhooks/openai/realtime` as an OpenAI webhook for `realtime.call.incoming`; copy OpenAI's signing secret into `OPENAI_WEBHOOK_SECRET`.
2. Create an OpenAI SIP endpoint, then route the Exotel SIP trunk to it. Configure the trunk to preserve these SIP headers on every inbound/outbound INVITE:
   - `X-IVVLYN-Client-Id: <clients.id>`
   - `X-IVVLYN-Project-Id: <projects.id>`
   - `X-IVVLYN-Lead-Id: <leads.lead_id>` (optional for unknown inbound callers)
3. Apply the migration using `npm run db:link` then `npm run db:push` after configuring `SUPABASE_DB_PASSWORD`.
4. Add `voice_context` to every active project. It must contain only approved facts. Do not place pricing, availability, offers, legal advice or possession dates in it.

## Custom voice

Create the custom voice in OpenAI using the actual speaker's consent recording and sample, then set `OPENAI_VAANI_VOICE_ID`. Do not clone a salesperson, celebrity, or customer without their explicit permission. If no ID is supplied, the gateway uses OpenAI's `marin` voice.

## Deliberate scope of this first cut

The Realtime model has tool definitions, but function-call execution and post-call summary delivery are intentionally not wired in this SIP webhook: those require a persistent Realtime event monitor/process, not a short-lived serverless webhook. Add that worker before booking real visits. The gateway already records every accepted call in `voice_calls`; the worker will append transcript/summary and safely execute only allowlisted backend tools.
