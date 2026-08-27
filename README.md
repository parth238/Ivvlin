# Ivvlin

Ivvlin is a real-estate AI sales workflow that combines a Next.js dashboard, a Vaani AI assistant for lead qualification and WhatsApp follow-up, and supporting integrations for CRM, messaging, and voice automation.

## Repository structure

- [ivvlyn-dashboard](ivvlyn-dashboard) — the main application and admin dashboard.
- [ivvlyn-dashboard/vaani-livekit](ivvlyn-dashboard/vaani-livekit) — the optional LiveKit voice agent for Vaani.
- [assets](assets) — older marketing assets and mockups.
- Root HTML files — static marketing pages and SEO files for the public website.

## Stack

- Next.js 16 + React 19 + TypeScript + Tailwind
- Supabase for auth, storage, and app data
- LiveKit, Deepgram, OpenAI, ElevenLabs, and Rumik for voice and AI flows
- WhatsApp / Meta or Interakt, n8n, and Zoho CRM integrations

## Quick start

From the repo root:

```powershell
Set-Location .\ivvlyn-dashboard
Copy-Item .env.local.example .env.local
npm ci
npm run dev
```

Open http://localhost:3000.

## Setup guide

Use the project-level setup instructions in [ivvlyn-dashboard/README.md](ivvlyn-dashboard/README.md). That file includes the end-to-end local setup for:

- environment variables
- Supabase setup
- dashboard startup
- voice-agent startup
- background workers
- quality checks and deployment notes

## Required environment variables

The app reads environment settings from [ivvlyn-dashboard/.env.local](ivvlyn-dashboard/.env.local). Start from [ivvlyn-dashboard/.env.local.example](ivvlyn-dashboard/.env.local.example) and replace placeholders before running the app.

At a minimum, the dashboard usually needs:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Typical feature groups include:

- Contact form: `CONTACT_SMTP_*`
- WhatsApp / Meta / Interakt: `INTERAKT_*`, `META_*`, `INTERNAL_INGEST_SECRET`
- Workflow automation: `N8N_*`, `CRON_SECRET`
- CRM: `ZOHO_*`
- Voice: `LIVEKIT_*`, `DEEPGRAM_API_KEY`, `RUMIK_API_KEY`, `VOICE_WORKER_SESSION_SECRET`
- AI providers: `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, `GROQ_API_KEY`

## Useful commands

```powershell
Set-Location .\ivvlyn-dashboard
npm run lint
npm run build
npm run db:verify
npm run worker:outbound
npm run worker:voice
npm run worker:vobiz
```

## Optional voice service

If you are using the LiveKit agent service:

```powershell
Set-Location .\ivvlyn-dashboard\vaani-livekit
pnpm install --frozen-lockfile
pnpm run dev
```

## Documentation

- [ivvlyn-dashboard/README.md](ivvlyn-dashboard/README.md)
- [VAANI_WORKFLOW_HANDOFF.md](VAANI_WORKFLOW_HANDOFF.md)
- [ivvlyn-dashboard/docs/rumik-voice-agent-handoff.md](ivvlyn-dashboard/docs/rumik-voice-agent-handoff.md)
- [ivvlyn-dashboard/docs/supabase-architecture.md](ivvlyn-dashboard/docs/supabase-architecture.md)
- [ivvlyn-dashboard/docs/whatsapp-platform-architecture-audit.md](ivvlyn-dashboard/docs/whatsapp-platform-architecture-audit.md)

## Deployment

The dashboard includes Vercel config in [ivvlyn-dashboard/vercel.json](ivvlyn-dashboard/vercel.json). Deploy the app with the full environment variable set. The voice agent can be deployed separately using its own Docker configuration.

## Notes

- Keep `.env.local` out of source control.
- Validate your Supabase and integration configuration before enabling production workflows.
- See the docs folder for architecture, migration, CRM, and WhatsApp notes as the project evolves.
