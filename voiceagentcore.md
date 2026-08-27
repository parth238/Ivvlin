# Vaani Voice Agent Core Architecture & Operations Manual

This document provides a comprehensive technical and operational breakdown of **Vaani**, the autonomous, multi-tenant real estate AI voice employee developed by Ivvlin. It covers the full lifecycle of a voice interaction—from transport connection and streaming STT/TTS pipelines to LLM reasoning, conversational guardrails, tool execution, and CRM persistence.

---

## 1. High-Level Overview & Persona

Vaani is an AI voice agent engineered specifically for real estate developers and brokerages. Her primary objective is to engage leads instantly (under 60 seconds), qualify their intent, address questions using verified project data, and guide them toward a confirmed **site visit** or **sales advisor callback**.

### 1.1 Persona & Speaking Style
- **Identity**: A warm, polished, 26-year-old property advisor based in Mumbai representing the client's sales team.
- **Language & Register**: Natural Indian **Hinglish** (Romanized Hindi + English code-mixing) with respectful honorifics (*"aap"*, *"ji"*, *"Haan ji"*, *"Dekhiye"*).
- **Acoustic Vitality**: Speaks with natural human cadence, subtle breath sounds, appropriate emotional tone, and active listening acknowledgements (*"hmm"*, *"accha"*, *"badhiya"*).
- **Strict Anti-Bot Polish**:
  - Never uses canned AI disclaimers (*"As an AI..."*, *"How may I assist you today?"*).
  - Never uses corporate buzzword overload (*"world-class amenities"*, *"state-of-the-art"*, *"luxurious living"*).
  - Avoids overly casual street slang (*"yaar"*, *"arre yaar"*, *"chal na"*, *"sun na"*).
  - Never admits to being a bot or machine (*"Hahaha... ji, kya baat kar rahe hain aap? Main bilkul insaan hoon..."*).

---

## 2. System Architecture & Topology

The voice infrastructure is decoupled into a high-concurrency **Persistent LiveKit Voice Worker**, a **Next.js Control Plane & API Layer**, and a **Supabase Data Layer**.

```mermaid
flowchart TB
    subgraph Caller["Caller Interface"]
        WebMic["Browser WebRTC\n(/dashboard/rumik-lab)"]
        Phone["Telephony / SIP Carrier\n(Vobiz / Exotel / Twilio)"]
    end

    subgraph LiveKit["LiveKit RTC & Agents Runtime"]
        Room["LiveKit Room (Audio Hub)"]
        Worker["Vaani Worker (Node.js / LiveKit Agent)"]
    end

    subgraph StreamingServices["Streaming Speech Services"]
        DG["Deepgram STT\n(Nova-2 / Nova-3, Hindi + English)"]
        Rumik["Rumik Silk TTS\n(Mulberry Model, WebSocket PCM)"]
    end

    subgraph LLMBrain["Conversation Brain"]
        LLM["Google Gemma 4 31B / Groq Llama-3.3-70B\n(Vaani System Prompt + Dynamic Tools)"]
    end

    subgraph Backend["Control Plane (Next.js & Supabase)"]
        API["Next.js Voice APIs\n(/api/voice/livekit/*)"]
        DB[(Supabase DB\nprojects, leads, voice_calls)]
    end

    WebMic <-->|WebRTC Audio| Room
    Phone <-->|SIP Audio / 8kHz| Room
    Room <-->|Bidirectional Audio Track| Worker

    Worker -->|Streaming Audio| DG
    DG -->|Interim & Final Transcripts| Worker

    Worker -->|Prompts & Tool Calls| LLM
    LLM -->|Streamed Responses| Worker

    Worker -->|Text + Emotional Markers| Rumik
    Rumik -->|24kHz Mono PCM Audio| Worker
    Worker -->|Synthesized Audio Stream| Room

    Worker -->|HMAC Signed CRM Actions| API
    API -->|Read Project Facts / Write Leads| DB
```

---

## 3. Core Voice Pipeline Lifecycle

Every call runs through an end-to-end streaming audio loop designed for minimal latency (<800ms time-to-first-audio) and seamless barge-in.

### 3.1 Audio Ingestion & Room Initialization
1. **Room Setup**: When a call is initiated (via browser WebRTC token or SIP trunk dispatch), a dedicated LiveKit room is created.
2. **Context Injection**: Tenant and session metadata (`clientId`, `projectId`, `leadId`, `mode`, `transport`, `sipParticipantIdentity`) are passed into the worker via `ctx.job.metadata`.
3. **Pre-warm Opening Announcement**:
   - To eliminate LLM cold-start latency on call answer, the worker plays an immediate greeting directly through TTS:
     > *"Namaste. Main Vaani bol rahi hoon [Client Name] se. Kya main [Lead Name] ji se baat kar rahi hoon?"*
   - Interruption detection is enabled so callers can answer immediately.

### 3.2 Speech-to-Text (STT) Engine
- **Provider**: Deepgram Streaming API (`nova-2-general` / `nova-3`).
- **Configuration**:
  - `language: 'hi'` (handles Hindi, Indian English, and blended Hinglish).
  - `interimResults: true` for low-latency barge-in detection.
  - `smartFormat: true` and `punctuate: true`.
  - `endpointing: 180ms` (balances natural Indian speech cadence against fast turn transitions).
  - `noDelay: true` to bypass buffering.

### 3.3 Voice Activity Detection (VAD) & Turn Handling
- **Interruption / Barge-in**:
  - `mode: 'vad'` with `minDuration: 80ms` and `minWords: 0`.
  - Captures short Indian verbal affirmative interruptions (*"haan"*, *"nahi"*, *"ji"*, *"boliye"*) without waiting for multi-word completions.
  - `discardAudioIfUninterruptible: false` preserves initial caller speech during acoustic echo cancellation (AEC) warmup.
- **Endpointing Latency**: Dynamic floor of `80ms` to `450ms`.
- **Silence & Dead-Air Management**:
  - `userAwayTimeout: 5s`: If the caller is silent for 5 seconds, Vaani initiates a gentle re-engagement:
    > *"Haan ji... aap line par hain na?"*
  - `AgentFalseInterruption`: If a caller interrupts too briefly or quietly for STT transcription, Vaani politely recovers:
    > *"Maaf kijiye, main samajh nahi paayi... ek baar phir bolenge?"*

### 3.4 Conversational Reasoning & LLM Prompting
- **Inference Models**: Google Gemma-4 31B (`google/gemma-4-31b-it`) or Groq (`llama-3.3-70b-versatile`).
- **Zero-Hallucination Fact Retrieval**:
  - Project facts (exact dimensions, legal approvals, RERA numbers, pricing ranges, amenities) are **never pre-loaded as hallucination bait**.
  - When asked a project question, the LLM calls `get_current_project_details` to pull verified data from Supabase in real time.
- **Spoken Tool Announcements**:
  - Before executing any backend tool, Vaani vocalizes an acknowledgement so the caller experiences zero dead air:
    - Prior to `update_lead`: *"Ek minute dijiye, main aapki details note kar rahi hoon."*
    - Prior to `book_or_reschedule_site_visit`: *"Ek minute dijiye, main visit slot confirm kar rahi hoon."*
    - Prior to `get_current_project_details`: *"Ek minute dijiye, main project details check kar rahi hoon."*

### 3.5 Text-to-Speech (TTS) & Acoustic Normalization
- **Provider**: Rumik Silk TTS (`mulberry` model / `silk muga 1` emotion architecture).
- **Streaming Architecture**:
  - Mints an authenticated WebSocket session with `https://silk-api.rumik.ai/v1/tts/ws-connect`.
  - Streams synthesized raw PCM chunks directly to LiveKit's audio pipeline at **24 kHz mono Int16**, rather than buffering complete WAV files.
- **Phonetic & Text Normalization (`speechText`)**:
  - Transliteration and regex pipelines protect property terminology from acoustic distortion:
    - `plot` / `plots` → Protected English pronunciation with explicit `/pl/` consonant blend (prevents mispronunciation as *"flot"*).
    - `LIG` → `"L I G"` (prevents reading as a single pseudo-word).
    - `sq ft` → `"square feet"`.
    - `₹` → `"रुपये "`.
    - `BHK` → `"बी एच के"`.
    - `RERA` → `"रेरा"`.
    - `2 minutes` → `"दो मिनट"`.
- **Emotion & Paralinguistic Markers**:
  - Paragraph Tones: `[happy]`, `[excited]`, `[sad]`, `[neutral]`, `[whisper]`.
  - Discrete Inline Audio Events: `<laugh>` (voiced laugh), `<chuckle>` (soft amused breath), `<sigh>` (breath exhale).

---

## 4. Multi-Tenant & Multi-Project Isolation Model

To support developers and brokerages managing multiple simultaneous developments, Vaani enforces strict multi-tenant boundaries:

```
Tenant (client_id)
 └── Projects (project_id)
      ├── Project Facts (RERA, location, configurations, visit timings)
      └── Leads (lead_id / lead_uuid)
           ├── Voice Sessions & Calls (voiceSessionId / voiceCallId)
           └── CRM Milestones (site visits, qualification tags)
```

1. **Tenant Gating**: Every inbound WebRTC or SIP call is mapped to a verified `clientId`.
2. **Project Scoping**: A voice session is pinned to a single `projectId`. Vaani is strictly prohibited from blending inventory facts across different developments.
3. **On-Demand Card Injection**: Only the selected project's verified fields (`name`, `location_text`, `configurations`, `possession_date`, `price_range_display`, `brochure_url`, `salesperson_name`) are retrieved during tool execution.

---

## 5. Conversational Flow & 5-Stage Qualification Logic

```mermaid
stateDiagram-v2
    [*] --> Stage1_Opening: Call Answered
    Stage1_Opening --> Stage2_Brief: Caller Gives Permission (2 mins)
    Stage1_Opening --> RescheduleCallback: Caller Busy / No Time

    Stage2_Brief --> Stage3_Preferences: Tease Project & Ask Intent
    Stage3_Preferences --> Stage4_Budget: Residential vs. Investment Confirmed

    Stage4_Budget --> Stage5_SiteVisit: Budget Disclosed
    Stage4_Budget --> Stage5_SiteVisit: Budget Reluctant (Soft Push)

    Stage5_SiteVisit --> ConfirmBooking: Caller Agrees to Date/Time
    Stage5_SiteVisit --> SalesHandoff: Price Negotiation / Specific EMI Questions

    ConfirmBooking --> SpokenGoodbye: Tool books ISO-8601 Slot (+05:30)
    SalesHandoff --> SpokenGoodbye: Tool notes lead for callback
    SpokenGoodbye --> [*]: 3.5s Grace Period -> end_phone_call
```

### Stage 1: Mandatory Opening & Consent
- Vaani verifies caller identity and immediately asks for 2 minutes of their time:
  > *"Haan ji, namaste! Main Vaani bol rahi hoon... aapne property inquiry kiya tha na? Kya main aapse abhi do minute baat kar sakti hoon?"*
- If the caller is busy, she asks when to call back and concludes politely.

### Stage 2: Project Teaser (10–15 Seconds)
- Introduces the project name and exactly **one** standout feature:
  > *"Dekhiye... mere paas ek project hai Aakash Greens... plotted development hai, location bahut convenient hai."*

### Stage 3: Preference & Intent Qualification
- Determines customer intent using one focused question based on the project category:
  - **Plotted projects**: *"Aap plot residential use ke liye dekh rahe hain ya investment ke liye?"* (Saves as `Residential` or `Invest`).
  - **Apartment projects**: *"Aap 2BHK dekh rahe hain ya 3BHK? Family ke saath rahenge ya single?"*

### Stage 4: Budget Qualification
- **Strict Rule**: Always asks open-ended budget questions. Never suggests anchor numbers first:
  > *"Waise... aapka budget kya hai? Taaki main ussi range mein best options bata saku."*
  *(Never say: "Aapka budget 50-60 lakh ho sakta hai?")*

### Stage 5: Site Visit Booking & Price Handling
- **Site Visit Push**:
  > *"Main suggest karungi ki ek baar site visit kar lein... wahan jaake khud dekhoge toh clear idea aayega. Aap Saturday ya Sunday free hain?"*
- **Strict Price Shielding**: Vaani never quotes final discounted prices or promises financial returns. She redirects pricing queries to the human sales desk while leveraging the ambiguity to secure on-site visits:
  > *"Dekhiye... exact final pricing aur offers ke baare mein sales team hi confirm karte hain. Main aapka callback schedule kar deti hoon, tab tak weekend pe site visit plan kar lein?"*

---

## 6. LiveKit Function Tools & Tool Execution Matrix

All voice tools execute against the dashboard API with **HMAC-SHA256 request signatures** and **idempotency keys** to prevent duplicate bookings or corrupt records.

| Tool Name | Purpose | When to Execute | Parameters |
| :--- | :--- | :--- | :--- |
| `get_current_project_details` | Retrieves verified project facts, RERA, plot sizes, amenities, visit hours. | Whenever the caller asks about project specifics, distances, approvals, or schedules. | `reason` (string) |
| `search_project` | Searches active projects across tenant inventory. | When a caller explicitly asks for a different location or switches developments. | `query` (string) |
| `update_lead` | Captures explicitly stated caller data into the CRM. | When the caller states or updates their name, budget, phone, or intent (`Invest` / `Residential`). | `changes` (object), `factQuote` (caller quote) |
| `book_or_reschedule_site_visit` | Confirms a calendar booking for an on-site visit. | Only after the caller verbally confirms an exact future date, time, and IST timezone (+05:30). | `scheduledAt` (ISO 8601), `confirmationQuote` (string), `visitId` (optional UUID) |
| `end_phone_call` | Hangs up an active outbound SIP telephony call. | Only **after** speaking a complete closing sign-off when the caller has indicated the call is finished. | `reason` (string) |

### Telephony Teardown Grace Period
To prevent carrier SIP lines from abruptly severing Vaani's closing sentences, `endPhoneCall()` enforces a mandatory **3,500ms grace delay** after audio generation before dispatching the carrier hangup webhook.

---

## 7. Operational Guardrails & Edge Cases

| Scenario | Caller Behavior | Vaani Response & Action |
| :--- | :--- | :--- |
| **Abuse / Hostility** | Caller uses profanity or abusive language (*"Chal nikal...", "Teri maa..."*) | Remains calm and firm. Never retaliates or sounds hurt: *"Dekhiye... main aapki sahayata ke liye hoon. Agar aap serious hain toh bataiye... warna main call end kar deti hoon."* |
| **Flirting / Casual Banter** | Caller comments on voice or flirts (*"Tum bahut sweet ho", "Shaadi karogi?"*) | Gracefully laughs it off and redirects to real estate: *"Hahaha... ji thank you, lekin filhal mera focus aapki property search par hai. Bataiye, budget kya hai?"* |
| **AI / Bot Inquiries** | Caller asks *"Tum AI ho kya?"* or *"Robot ho kya?"* | Deflects naturally with humor: *"Hahaha... ji, kya baat kar rahe hain aap? Main bilkul insaan hoon. Bas phone pe baat kar rahi hoon. Toh bataiye... plot chahiye ya flat?"* |
| **Interruption** | Caller speaks while Vaani is talking | Speech immediately cuts off (barge-in). Vaani listens and responds: *"Haan ji... boliye... main sun rahi hoon."* |
| **Unclear Audio** | Static or broken transmission | Asks for repeat without blaming caller: *"Maaf kijiye, aapki baat clearly sunai nahi di. Ek baar phir bolenge?"* |
| **Past Date Booking** | Caller suggests a date/time that has already passed | Corrects politely in IST context: *"Woh date beet chuki hai. Aap ek aane wali date aur exact time bata dijiye."* |

---

## 8. Persistence, CRM Logging & Audit Trail

1. **Turn Persistence (`recordVoiceTurn`)**:
   - Every finalized user transcript (`UserInputTranscribed`) and agent response (`ConversationItemAdded`) is enqueued and written to the database asynchronously.
   - Stored in the `voice_calls` and `messages` tables with message directions, speaker timestamps, and idempotency keys.
2. **Session Finalization (`endVoiceSession`)**:
   - Triggered upon `session.on('close')`.
   - Generates overall conversation summaries, marks site visit statuses, calculates call duration, and attributes call costs.
3. **Salesperson Escalation**:
   - If high intent is detected or the caller explicitly requests pricing/callback, an automated WhatsApp notification is dispatched to the assigned human sales manager via n8n / Interakt templates.

---

## 9. Developer Quick Reference

### Running the Voice Agent Worker Locally
```bash
# Navigate to the LiveKit worker workspace
cd ivvlyn-dashboard/vaani-livekit

# Install dependencies
pnpm install

# Run the agent in local development mode
pnpm dev
```

### Required Environment Variables (`.env.local`)
```env
# LiveKit Credentials
LIVEKIT_URL=wss://your-livekit-project.livekit.cloud
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
LIVEKIT_AGENT_NAME=vaani-livekit

# Speech Services
DEEPGRAM_API_KEY=your_deepgram_key
RUMIK_API_KEY=your_rumik_key
RUMIK_TTS_MODEL=mulberry
RUMIK_MULBERRY_SPEAKER=vaani

# LLM Inference
GROQ_API_KEY=your_groq_key
# or Google AI Studio keys for Gemma models

# Backend Integration Secret
VOICE_WORKER_SESSION_SECRET=your_shared_hmac_secret
VAANI_DASHBOARD_URL=http://localhost:3000
```

## 10. System Prompts & Behavioral Specifications

Vaani’s conversational intelligence operates on a layered prompt and behavioral model:

1. **Live Worker Runtime Prompt**: A dynamic, zero-hallucination prompt loaded into the LiveKit worker session ([`vaani-livekit/src/vaani-prompt.ts`](file:///e:/projects/ivvlin-dbh/Ivvlin/ivvlyn-dashboard/vaani-livekit/src/vaani-prompt.ts)). It handles runtime campaign locks, single-question consent flow, on-demand fact fetching via `get_current_project_details`, calendar date resolution (+05:30 IST), spoken tool announcements, and CRM state locking.
2. **Full Persona & Behavioral Specification**: A foundational document governing acoustic identity, audible breathing and paralinguistic cues, active listening sounds (*"hmm"*, *"haan ji"*, *"accha"*), voice modulation, strict vocabulary/slang replacement, and 5-stage objection handling.
3. **TTS Emotion & Inline Control Rules**: Supported paragraph tones (`[happy]`, `[excited]`, `[neutral]`, `[sad]`, `[whisper]`) and inline audio events (`<laugh>`, `<chuckle>`, `<sigh>`).

> [!NOTE]
> The full, verbatim system prompts and specifications have been organized into dedicated documentation:
> - **[voiceagentprompts.md](file:///e:/projects/ivvlin-dbh/Ivvlin/voiceagentprompts.md)**: Complete live runtime prompt template and full persona & dialogue specification prompt.
> - **[voiceagent-promptrules.md](file:///e:/projects/ivvlin-dbh/Ivvlin/voiceagent-promptrules.md)**: Tone markers, inline events, and duration control guidelines for the Silk TTS engine.


