# Ivvlyn dashboard setup guide

This project is the main Ivvlin application: the Next.js dashboard, lead-management workflows, AI agent integrations, and supporting automation for real-estate sales operations.

## Prerequisites

Before starting, make sure you have:

- Node.js 24 or later
- npm
- pnpm 10 or later for the LiveKit voice service
- A Supabase project and credentials
- Optional third-party credentials for messaging, CRM, voice, and AI providers

## Local setup

From the repository root:

```powershell
Set-Location .\ivvlyn-dashboard
Copy-Item .env.local.example .env.local
npm ci
npm run dev
```

Then open http://localhost:3000.

## Environment configuration

Copy the sample file and fill in the values you need:

```powershell
Set-Location .\ivvlyn-dashboard
Copy-Item .env.local.example .env.local
```

The most important variables are:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

The project also supports additional environment groups for:

- contact form emails
- Meta / Interakt messaging
- n8n workflows and cron automation
- Zoho CRM syncs
- LiveKit and voice services
- Deepgram, ElevenLabs, OpenAI, Groq, and Rumik

See [.env.local.example](.env.local.example) for the full list.

## Required features by environment

### Core app

```powershell
Set-Location .\ivvlyn-dashboard
npm run dev
npm run lint
npm run build
```

### Database and Supabase

Database commands use the configuration in `.env.local` and are useful during setup and migrations:

```powershell
Set-Location .\ivvlyn-dashboard
npm run db:verify
npm run db:link
npm run db:push
```

> `db:link` and `db:push` may require `SUPABASE_DB_PASSWORD`.

### Background workers

Only run workers that match your configured integrations:

```powershell
Set-Location .\ivvlyn-dashboard
npm run worker:outbound
npm run worker:voice
npm run worker:vobiz
```

### LiveKit voice agent

The voice service lives under [vaani-livekit](vaani-livekit):

```powershell
Set-Location .\ivvlyn-dashboard\vaani-livekit
pnpm install --frozen-lockfile
pnpm run dev
```

For production-style local startup:

```powershell
Set-Location .\ivvlyn-dashboard\vaani-livekit
pnpm run start
```

Or with Docker:

```powershell
Set-Location .\ivvlyn-dashboard\vaani-livekit
docker compose up --build
```

## Contact form email setup

The `/contact` endpoint submits demo requests via `POST /api/contact`. Add these variables before enabling the contact form in production:

- `CONTACT_SMTP_HOST`
- `CONTACT_SMTP_PORT`
- `CONTACT_SMTP_USER`
- `CONTACT_SMTP_PASS`
- `CONTACT_TO_EMAIL`
- `CONTACT_FROM_EMAIL`

## Local validation checklist

Before shipping or testing live workflows, confirm:

1. Supabase variables are set and the app loads without auth issues.
2. Your `.env.local` includes required integration secrets.
3. `npm run build` passes.
4. Any configured workers are running when needed.
5. Voice-related settings are configured if you are testing the LiveKit flow.

## Related docs

- [../README.md](../README.md)
- [docs/rumik-voice-agent-handoff.md](docs/rumik-voice-agent-handoff.md)
- [docs/supabase-architecture.md](docs/supabase-architecture.md)
- [docs/supabase-pending-work.md](docs/supabase-pending-work.md)
- [docs/whatsapp-platform-architecture-audit.md](docs/whatsapp-platform-architecture-audit.md)

## Deployment

The dashboard includes Vercel config in [vercel.json](vercel.json). Deploy it with the same environment variables used locally. The voice agent can be deployed separately via its own Docker setup.

## Notes

- Keep `.env.local` local and do not commit it.
- Most of the app features are integration-driven, so setup is environment-sensitive.
- If a workflow is not needed, leave the related environment variables unset until you enable that feature.