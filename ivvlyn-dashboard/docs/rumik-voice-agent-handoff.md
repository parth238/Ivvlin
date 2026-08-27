# Vaani Voice Agent — Engineering Handoff

## Purpose

Vaani is a multi-project real-estate voice sales agent. A call/session must be locked to exactly one client, lead and project, so it never mixes facts between projects. The agent speaks Hindi/Hinglish, qualifies interest and guides a lead toward a callback or site visit.

## Current stack

| Part | Service / code |
| --- | --- |
| Database and tenant/project mapping | Supabase |
| Web backend | Next.js API routes |
| Speech-to-text | Deepgram Nova-3 |
| Conversation brain | Groq (`llama-3.3-70b-versatile`) |
| Speech output | Rumik Silk TTS (Mulberry) |
| Earlier phone/SIP design | OpenAI Realtime SIP + Exotel design |

## Multi-project safety model

1. Every project belongs to a Supabase `client_id`.
2. A voice session receives a `projectId`; every backend query filters by the signed-in user’s `clientId` **and** that project ID.
3. The backend creates a project card from only the selected project’s approved fields:
   - name/display name, location, description, configurations
   - possession, pricing status, brochure, map, video, salesperson
4. That card is injected into Vaani’s system prompt for the session. The prompt explicitly prohibits blending facts from any other project or inventing price, availability, legal/RERA, offer, or possession information.

This supports 8–9+ active projects under a client as long as every lead/call resolves to one project ID.

## Supabase data involved

### `projects`

Important fields: `id`, `client_id`, `name`, `display_name`, `is_active`, `location_text`, `description`, `configurations`, `possession_date`, `price_range_display`, `brochure_url`, `map_link`, `video_url`, `salesperson_name`, `voice_context`.

`voice_context` is an approved spoken-facts field used by the older SIP route. Project-card fields are used by the browser Rumik lab.

### `leads`

Important fields: `lead_id`, `client_id`, `name`, `primary_project_id`, `primary_project_name`, `budget`, `bhk_preference`, `loan_required`, `purchase_timeline`, `ai_summary`.

### `voice_calls`

Durable call audit table from migration `supabase/migrations/20260727120000_vaani_voice_calls.sql`. It contains tenant, lead, project, provider call ID, status, transcript, summary and metadata.

## Existing code

### Prompt and project-card generation

- `src/lib/voice/vaani-system-prompt.ts`
  - `makeProjectCard()` builds the isolated project facts block.
  - `makeVaaniSystemPrompt()` contains Hindi/Hinglish persona, qualification rules, safety, identity and project isolation rules.

### Current browser Voice Lab

- Page: `/dashboard/rumik-lab`
- UI: `src/components/dashboard/voice/RumikVaaniLab.tsx`
- Deepgram transcription: `src/app/api/voice/deepgram/transcribe/route.ts`
- Groq + Rumik response: `src/app/api/voice/rumik/respond/route.ts`

Flow today:

```
Browser microphone
  → Next.js /api/voice/deepgram/transcribe
  → Deepgram Nova-3
  → Next.js /api/voice/rumik/respond
  → Supabase loads the one selected project
  → Groq with Vaani system prompt + project card
  → Rumik Silk TTS
  → Browser playback
```

The lab has browser-side speech/silence detection. It sends a completed turn to the server, then plays a complete Rumik response. It is a functional integration test, not yet the production real-time calling runtime.

### Previous OpenAI Realtime/SIP voice backend

- Incoming-call webhook: `src/app/api/webhooks/openai/realtime/route.ts`
- Realtime session configuration: `src/lib/voice/realtime-session.ts`
- Browser OpenAI lab: `/dashboard/voice-lab`
- SIP launch notes: `docs/vaani-openai-realtime-sip.md`

This route accepts OpenAI `realtime.call.incoming`, reads SIP headers `X-IVVLYN-Client-Id`, `X-IVVLYN-Project-Id`, and optional `X-IVVLYN-Lead-Id`, loads only that tenant/project/lead, inserts a `voice_calls` record, and accepts the call with scoped context.

## Required environment variables

Never put keys in source control or browser code.

```env
DEEPGRAM_API_KEY=...
GROQ_API_KEY=...
RUMIK_API_KEY=...

# Only for the older OpenAI Realtime/SIP implementation
OPENAI_API_KEY=...
OPENAI_WEBHOOK_SECRET=...
OPENAI_VAANI_VOICE_ID=... # optional
```

The Rumik and Groq keys are server-only. Deepgram is server-side for current turn transcription. The old temporary-token browser WebSocket experiment is in `src/app/api/voice/deepgram/token/route.ts`, but Deepgram currently returned a 401 on the temporary JWT Listen WebSocket while accepting the permanent key server-side; do not expose the permanent key to solve that.

## Current limitation / required production work

The current Rumik lab is not a complete low-latency telephone agent. A production implementation needs a persistent WebSocket worker/service (not a Next.js serverless route):

```
Telephony or browser WebRTC
  ↔ persistent voice worker
      ↔ Deepgram streaming STT + production VAD/noise filtering
      ↔ Groq streaming LLM + existing project-card/prompt/tool layer
      ↔ Rumik streaming PCM TTS
  ↔ caller
```

Required behaviour:

- server-side VAD designed for real speech/noise, not browser volume threshold alone
- barge-in: cancel Rumik output immediately when caller begins speaking
- stream LLM tokens to Rumik so playback starts before the complete response
- maintain conversation state per call and persist transcript/summary/outcome
- use telephony codec conversion for calls (Rumik PCM 24 kHz ↔ provider format such as 8 kHz µ-law)
- allowlisted tools only: save qualification, request callback, book site visit; no tool action is considered complete until the backend confirms it
- logs, retries, rate limits, per-call cost tracking and error recovery

Recommended runtime choices: Pipecat or LiveKit worker service. Rumik publishes integrations for both. Keep Next.js/Supabase as the control plane and data/tool backend.

## Important note on Rumik

Rumik’s publicly documented API is TTS/streaming TTS, not a documented turnkey hosted agent API. Use it as the voice-output provider inside the runtime above. If Rumik offers a private “live agent” product, confirm before adopting it that it supports per-call dynamic variables/system prompt, custom webhooks/tools, client/project metadata, and transcript/call events. Without these, it cannot safely use our per-lead project-card model.

## Suggested next implementation order

1. Build the persistent voice worker locally with Deepgram streaming STT, Groq streaming, Rumik streaming and barge-in.
2. Reuse `makeProjectCard()` and `makeVaaniSystemPrompt()`; do not duplicate project-selection logic inside the worker.
3. Add authenticated session creation: session ID resolves server-side to `clientId`, `leadId`, and `projectId`.
4. Persist utterances, final transcript, outcome and cost to `voice_calls`/activities.
5. Connect Exotel/Twilio SIP/WebRTC after browser quality is accepted.
6. Load-test Hindi/Hinglish, fan/office noise, interruptions, multi-project isolation, price/availability refusal and booking/callback tools.

## Running the existing lab

```bash
cd ivvlyn-dashboard
npm run dev
```

Open `http://localhost:3000/dashboard/rumik-lab` while authenticated to a client workspace. Select a project and test with a microphone.
