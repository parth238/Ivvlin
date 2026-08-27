# Ivvlin Supabase architecture (employee guide)

Short map of how our shared Supabase CRM works today. One project serves every company (SSP, Airen, future clients). There are **no per-company databases**.

**Project:** `lljcjhustpnrnozrlazd` (`realestate-crm`)  
**App:** `ivvlyn-dashboard` (Next.js) + n8n on `n8n.ivvlin.com`

---

## Mental model

```
Meta / WhatsApp / Interakt / Zoho
            │
            ▼
     n8n (Vaani workflows)
            │  writes with service_role
            ▼
┌──────────────────────────────────────┐
│  Supabase Postgres (shared tables)   │
│  every row scoped by client_id       │
└──────────────────────────────────────┘
            │  Realtime + RLS
            ▼
  Client dashboard  │  Salesperson app  │  Admin console
  (role=client)     │  (role=salesperson)│  (role=admin)
```

- **Tenant key:** `client_id` (UUID on almost every business table).
- **Identity:** `auth.users` → `profiles` (`role`, `client_id`, `full_name`).
- **Live clients today:**
  - **SSP** — `370d4053-be24-4368-8f8b-68d8d9da4b03` (Sarthak Singapore Group)
  - **Airen** — `1fe4e5ee-beef-493c-8b2d-4e2b64561e47` (Airen Group)

---

## Who can log in

| `profiles.role` | Sees | Scope |
|---|---|---|
| `admin` | `/admin` + impersonate any tenant | All clients |
| `client` | `/dashboard/*` | Their `client_id` only |
| `salesperson` | `/salesperson/*` | Their `client_id`; leads via assignment / `can_view_all_leads` |

SSP example: owner `info@sarthaksingapore.com` (client), Priyanka (salesperson).  
Airen example: owner `info@airengroup.com` (client) — portal `/login/airen`.

---

## Core tables (what matters day to day)

| Table | Purpose |
|---|---|
| `clients` | Company record (name, credits, default salesperson fields) |
| `profiles` | Login → role + company |
| `projects` | Inventory / projects per client (CTWA, Meta forms, salesperson labels) |
| `leads` | CRM lead. Business key = `lead_id` (text). PK = `id` (uuid) |
| `messages` | WhatsApp/thread messages. **`messages.lead_id` = `leads.id` (uuid)** |
| `conversations` | Inbox/conversation log. **`conversations.lead_id` = `leads.lead_id` (text)** |
| `site_visits` | Booked visits (`lead_id` text business key + `client_id`) |
| `activities` | Timeline / audit-ish events |
| `credit_logs` | Lead credit consumption |
| `salespeople` | Multi salesperson directory per company |
| `project_salesperson_assignments` | Project → salesperson (primary flag) |
| `client_integrations` | Per-client Interakt / Meta / Zoho / Vaani credentials |
| `client_message_templates` | Per-client WhatsApp template names by purpose |

**Join trap (easy to break inbox):**  
`conversations.lead_id` ≠ `messages.lead_id` types. See `docs/supabase-rolled-out-schema.md`.

---

## Salespeople & assignment

1. Create Auth user → `profiles.role = 'salesperson'`, set `client_id`.
2. Insert `salespeople` row with `profile_id` + `can_view_all_leads` (true = company-wide like Priyanka).
3. Link projects in `project_salesperson_assignments` (`is_primary` for auto-assign).
4. Helper: `resolve_primary_salesperson_for_project(project_id)` → profile uuid for `leads.assigned_to_user_id`.
5. Access helper: `ivv_can_access_lead(client_id, assigned_to_user_id)` used by RLS.

---

## Credentials (multi-tenant)

- Secrets live in `client_integrations.secrets` (service_role / `get_client_integration` RPC only).
- Non-secret routing (page id, WhatsApp number, etc.) in `client_integrations.config`.
- Templates: `client_message_templates`.
- **App wiring (Next.js):**
  - Outbound Interakt sends → `resolveInteraktApiKey(clientId)` (Supabase first; SSP env fallback only)
  - Dashboard Zoho upsert → `resolveZohoCredentials(clientId)` (skip if unset — Airen safe)
  - Interakt ingest → resolve `client_id` from body, webhook secret, or WA number (no silent cross-tenant dump)
- Prefer Supabase for Airen / new onboardings; SSP may still use Docker env until n8n cutover.

---

## Row Level Security (RLS)

- Enabled on tenant tables.
- Client owners see all rows for their `client_id`.
- Salespeople see assigned leads **or** all company leads if `can_view_all_leads`.
- Admins bypass via `ivv_current_is_admin()`.
- n8n / workers use **service_role** (bypasses RLS) — always filter by `client_id` in code.

---

## Realtime (two-way live UI)

Publication `supabase_realtime` includes:

- `leads`, `site_visits`, `messages`, `conversations`

**UI wiring:**

| Surface | How |
|---|---|
| Client / admin tenant dashboard | `DashboardRealtime` (home, visits, …) + inbox / leads local `postgres_changes` |
| Leads table | `LeadsClient` merges INSERT/UPDATE for that `clientId` (works for SSP **and** Airen) |
| Salesperson app | Loads live leads from `/api/salesperson/leads`, subscribes to `leads` + `site_visits`, PATCH/POST writes back |

Same DB row → salesperson edit appears on admin leads without refresh (and vice versa).

---

## How a lead flows

1. Meta Instant Form / CTWA / organic WhatsApp → webhook → n8n.
2. n8n upserts `leads` (+ `messages` / `credit_logs`) with correct `client_id`.
3. Vaani replies on WhatsApp (Interakt); syncs score/stage/budget/visit intent.
4. Site visit → `site_visits` + lead `stage`.
5. Optional Zoho sync (SSP).
6. Dashboards read the same rows; Realtime pushes UI updates.

---

## Onboarding a new company (checklist)

1. Insert `clients` row.
2. Create owner Auth user + `profiles` (`role=client`, `client_id`).
3. Seed `client_integrations` (interakt/meta/zoho/vaani) + templates.
4. Add `projects`.
5. Add salesperson Auth users + `salespeople` + project assignments.
6. Point n8n workflow at that `client_id` (Airen-style `-v2` webhooks).
7. Confirm Realtime + dashboard login with that tenant.

---

## Related docs

- `docs/supabase-rolled-out-schema.md` — messaging/inbox join details  
- `docs/supabase-pending-work.md` — known gaps  
- Migrations: `supabase/migrations/` (especially `*_client_integrations_*`, `*_multi_client_salesperson_realtime*`)

---

*Last updated: Aug 2026 — reflects live shared project with SSP + Airen.*
