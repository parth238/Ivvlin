# Vaani Web Voice Audit

**Audit date:** 2026-08-22  
**Scope:** Browser-only Voice Lab (`/dashboard/rumik-lab`) and the supplied LiveKit voice source inventory. No Vobiz/SIP phone call was started, and no phone-test control was used.

## Executive summary

The web path can issue a LiveKit session, dispatch a worker, establish the worker's room connection, and generate Vaani's opening TTS. This was observed in all three browser-only iterations after aligning the worker name for the test process.

The browser runner was denied microphone access by the system in all three iterations. Therefore, this audit verifies server-side dispatch and opening-TTS generation, but **does not certify microphone capture, Hindi/Hinglish transcription, barge-in, audible playback, or multi-turn conversation quality** on a real device.

The highest-priority improvements are:

1. Enforce tenant access on the shared Voice Lab and token route.
2. Eliminate the browser/worker default agent-name mismatch.
3. Preflight microphone access before creating a LiveKit dispatch, so denied permissions do not create orphaned jobs or provider usage.
4. Simplify the prompt and remove hard-coded project claims that can conflict with the selected project card.

## Files reviewed

The supplied inventory was reviewed with emphasis on the active browser LiveKit path:

- `vaani-livekit/src/vaani-prompt.ts`
- `vaani-livekit/src/main.ts`
- `vaani-livekit/src/agent.ts`
- `vaani-livekit/src/rumik-tts.ts`
- `vaani-livekit/src/agent.test.ts`
- `src/components/dashboard/voice/RumikVaaniLab.tsx`
- `src/app/api/voice/livekit/token/route.ts`
- `src/app/dashboard/rumik-lab/page.tsx`
- `src/lib/auth/getUser.ts`
- `docs/rumik-voice-agent-handoff.md`

## Browser-only test results

No outgoing phone-call endpoint was invoked. The tests used **Start Vaani** only.

| Iteration | Project context | Token + dispatch | Worker result | Browser result | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | Aakash Greens | `POST /api/voice/livekit/token` returned `200`; worker received the job | Connected to room and completed opening-TTS inference | `Permission denied by system` for microphone | Backend pass; browser speaking test blocked |
| 2 | Airen Woodlands | Dispatch received by the correctly named worker | Connected to room and completed opening-TTS inference | `Permission denied by system` for microphone | Backend pass; browser speaking test blocked |
| 3 | Safal Garden City | Dispatch received by the correctly named worker | Connected to room and completed opening-TTS inference | `Permission denied by system` for microphone | Backend pass; browser speaking test blocked |

### Test observations

- The initial configuration had a worker-name mismatch: the token route defaults to `rumik-vaani-local`, while the agent defaults to `vaani-livekit`. For the audit only, the worker was launched with an in-memory `LIVEKIT_AGENT_NAME=rumik-vaani-local` override; no environment file was changed.
- Once aligned, the worker registered and accepted every browser dispatch. Opening-TTS inference completed in each run.
- The browser automation environment did not expose a usable microphone. A real-device test with an allowed microphone is still required.
- The worker reported roughly **2.8 GB** process memory against a **1 GB advisory warning threshold**. It also emitted repeated `rotateSegment called while previous segment is still being rotated` warnings during job startup.
- Browser console and server logs showed Supabase's warning that `auth.getSession()` data may not be authenticated. The current shared helper uses that method for authorization decisions.

## Findings and improvements

### P0 — Tenant isolation is not enforced on the web Voice Lab

`src/app/dashboard/rumik-lab/page.tsx` queries every active project, not only projects belonging to the signed-in user's `clientId`. The token route repeats that shared-surface behavior: it looks up a project by ID and `is_active`, then builds context for the project's owning client without requiring it to match the signed-in user's client.

**Risk:** Any authenticated client user who can reach the lab may see other clients' project names and create a browser session using another tenant's project facts.

**Improve:**

- Default to `projects.client_id = auth.clientId` in both the page and token route.
- If cross-tenant testing is genuinely required, gate it behind an explicit admin role and log each use with actor, client, project, and reason.
- Add an authorization test proving a client user cannot obtain a token for another tenant's project.

### P0 — The browser and worker use different default agent names

The browser token route defaults to `rumik-vaani-local`; the worker defaults to `vaani-livekit`. A fresh environment with neither variable explicitly set dispatches work to a name no worker has registered.

**Improve:** Define one explicit `LIVEKIT_WEB_AGENT_NAME` configuration value and use it for both browser-session dispatch and worker startup. Fail startup or token issuance with a clear configuration error when the names do not match.

### P0 — Prompt examples can invent project details

`vaani-prompt.ts` contains fixed example text such as **Jogeshwari**, **2BHK/3BHK**, and **ready-to-move** in its mandatory flow and samples. Those details can be false for the selected project, especially for commercial and plotted inventory.

The prompt also has contradictory flow instructions:

- An early rule says the first post-consent question must be residential versus investment.
- Stage 1 says the first post-consent question must be home versus plot versus flat.
- The final opening override again requires residential versus investment.
- `main.ts` plays a different hard-coded opening directly through TTS.

**Improve:** Replace the large scripted flow with a compact, ordered policy:

1. Use only the verified project card and lead context.
2. If information is absent, say it needs advisor confirmation.
3. Ask exactly one qualification question selected by the project's stored category.
4. Never use example location, configuration, possession, price, or amenity facts in executable instructions.
5. Keep the opening in one place—preferably application code with a short prompt rule that describes its intent.

### P1 — Microphone permission is requested after work has already started

`RumikVaaniLab.start()` requests a token and dispatches the agent before it enables the browser microphone. In every audit iteration, a dispatch and opening TTS were generated even though microphone permission was denied. This can create empty rooms, unnecessary provider work, and a poor recovery path.

**Improve:**

- Request and validate microphone access before calling `/api/voice/livekit/token`.
- Add a connection timeout and a visible recovery state with browser-specific permission instructions.
- If the client never joins or disconnects before a human participant appears, terminate the server-side job promptly.
- Record a `permission_denied` session outcome without recording the caller's audio.

### P1 — Prompt demands are not supported by the TTS contract

The prompt repeatedly requires audible breathing, laughing, active-listening sounds during user speech, and changing emotional delivery. The Rumik adapter instead sends plain text with a stable, professional description that specifically says to avoid giggling, excessive excitement, teasing, and theatrical expression.

**Impact:** The LLM may emit unnatural filler or attempt to satisfy instructions that the TTS layer cannot reliably render. Active backchannels can also conflict with turn detection and interruption handling.

**Improve:** Keep the TTS description as the source of voice style. Remove audible-breath and mandatory-laughter directions from the LLM prompt. Implement any desired backchannel behavior in a measured, interrupt-safe audio policy, then test it with real users before enabling it.

### P1 — Worker resource and lifecycle behavior need bounds

The test worker logged about 2.8 GB of memory, exceeding its 1 GB advisory threshold, and emitted segment-rotation warnings for each new job. Jobs did shut down after the browser session ended, but the warning deserves investigation before concurrency is increased.

**Improve:**

- Establish an idle baseline and per-job memory budget.
- Add concurrency, job-duration, no-participant, and graceful-shutdown limits.
- Investigate the repeated recorder-segment rotation warning and suppress only after proving it is harmless.
- Emit structured metrics for dispatch latency, room join, first TTS byte, first audio frame, permission failure, ASR finalization, interruption, and job cleanup.

### P1 — Authentication helper should authenticate the session before authorization

`getUserWithProfile()` derives the user from `supabase.auth.getSession()`. Supabase warned during the test that this value can originate from the storage medium and may not be authentic.

**Improve:** Use `supabase.auth.getUser()` for server-side authorization, handle its error state, and then resolve the profile. Cover the Voice Lab token route with an expired/tampered-session test.

### P2 — Voice test coverage is insufficient and provider-dependent

`agent.test.ts` uses an LLM judge and external inference, making tests non-deterministic and potentially billable. It does not cover the browser token route, worker-name alignment, tenant authorization, project-card isolation, microphone denial, prompt contradictions, or audio lifecycle behavior.

**Improve:**

- Add deterministic unit tests for project-category selection, prompt facts, E.164/custom-number validation, and authorization guards.
- Add API integration tests with mocked LiveKit dispatch and Supabase clients.
- Add an opt-in real-device test suite that records only consented test audio and scores Hindi/Hinglish ASR, first-audio latency, interruption, factuality, and clean shutdown.
- Make external-provider evaluation tests opt-in and clearly labeled by expected cost.

### P2 — Stale documentation and dead data increase maintenance risk

The handoff document describes an older Deepgram → Groq → Rumik browser flow, while `/dashboard/rumik-lab` currently uses the LiveKit worker path. The page also queries `leadData` but renders hard-coded demo leads instead.

**Improve:** Update the handoff document to describe the active LiveKit architecture and remove the unused lead query, or render the authorized workspace leads deliberately.

### P2 — Conversation tuning needs real-device acceptance tests

The worker forces Deepgram `language: 'hi'`, uses a five-second away timeout, and allows an 80 ms VAD interruption. These may be good settings, but they were not validated in this audit because the system denied microphone access.

**Improve:** Test Hindi, Hinglish, English project names, numbers, budget ranges, short confirmations, fan/office noise, and interruptions. Consider a longer away threshold or only starting the away timer after Vaani has completed her opening.

## Recommended implementation order

1. Restrict browser lab projects and token issuance to the signed-in tenant; add admin-only cross-tenant access only if needed.
2. Unify the worker and browser agent names with one explicit setting and a startup validation.
3. Move microphone permission preflight ahead of token/dispatch, then add a no-participant cleanup path and connection timeout.
4. Replace the contradictory prompt flow with a concise, fact-safe policy; remove fixed project claims and unsupported audible-breath/backchannel requirements.
5. Instrument latency, memory, job lifecycle, and permission outcomes; resolve the recorder warning before enabling higher concurrency.
6. Run a real-device acceptance matrix with a permitted microphone, then separately test three spoken turns per project category before production phone rollout.

## Real-device acceptance matrix

Run these only in the browser lab, not through Vobiz/SIP:

| Scenario | Expected result |
| --- | --- |
| Allow microphone, start one residential project | Connects, opening plays once, first user turn is transcribed, and Vaani asks one relevant qualification question |
| Hindi/Hinglish budget and configuration response | Number and BHK are transcribed correctly; reply does not invent price or availability |
| Commercial and plotted project contexts | Vaani does not call a shop/plot a flat or introduce residential facts |
| Interrupt Vaani with “haan” / “nahi” | Speech stops promptly, short input is retained, and one appropriate reply follows |
| Deny microphone | Clear permission guidance; no long-lived empty job or unnecessary opening TTS |
| Attempt another tenant's project as a client user | Project is absent from the list and token route returns `403` |

## Audit conclusion

The LiveKit control-plane path is operational after agent-name alignment: all three browser-only runs dispatched successfully and generated opening TTS. The end-user voice experience is not yet validated because the test browser was denied microphone access. Resolve tenant isolation, naming, permission sequencing, and prompt-factuality issues before treating the browser lab as production-ready or extending it to phone calling.
