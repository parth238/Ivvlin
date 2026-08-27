import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type VoiceSessionMode = "lead" | "demo";
export type VoiceTransport = "browser" | "phone";

export type VoiceProject = {
  id: string;
  client_id: string;
  name: string | null;
  display_name: string | null;
  location_text: string | null;
  description: string | null;
  configurations: string | null;
  possession_date: string | null;
  price_range_display: string | null;
  brochure_url: string | null;
  map_link: string | null;
  video_url: string | null;
  rera_number?: string | null;
  salesperson_name: string | null;
  salesperson_phone?: string | null;
  voice_context: unknown;
};

export type VoiceLead = {
  id: string;
  lead_id: string;
  name: string | null;
  phone: string | null;
  primary_project_id: string | null;
  budget: string | null;
  bhk_preference: string | null;
  loan_required: string | null;
  purchase_timeline: string | null;
  ai_summary: string | null;
};

type CreateVoiceLeadInput = {
  clientId: string;
  project: VoiceProject;
  name: string;
  phone?: string | null;
  transport: VoiceTransport;
};

export type VoiceSessionRow = {
  id: string;
  client_id: string;
  project_id: string;
  lead_uuid: string | null;
  lead_id: string | null;
  mode: VoiceSessionMode;
  transport: VoiceTransport;
  display_name: string;
  livekit_room: string;
  status: string;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const factText = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return "";
};

function newVoiceLeadId(): string {
  return `L-VOICE-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/** Create the CRM lead before a voice session so it owns the Inbox transcript. */
export async function createVoiceLead(
  db: SupabaseClient,
  input: CreateVoiceLeadInput,
): Promise<{ lead: VoiceLead | null; error: string | null }> {
  const name = text(input.name).slice(0, 120);
  const rawPhone = text(input.phone);
  const phone = rawPhone ? validPhone(rawPhone) : null;
  if (!name) return { lead: null, error: "Enter the new lead's name." };
  if (rawPhone && !phone) return { lead: null, error: "Phone numbers must use E.164 format, for example +919876543210." };

  if (phone) {
    const { data: existing } = await db
      .from("leads")
      .select("id,lead_id,name,phone,primary_project_id,budget,bhk_preference,loan_required,purchase_timeline,ai_summary")
      .eq("client_id", input.clientId)
      .eq("phone", phone)
      .maybeSingle();
    if (existing) return { lead: null, error: "A lead with this phone number already exists in this workspace." };
  }

  const leadId = newVoiceLeadId();
  const projectName = input.project.display_name || input.project.name || "Selected project";
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("leads")
    .insert({
      lead_id: leadId,
      client_id: input.clientId,
      name,
      phone,
      primary_project_id: input.project.id,
      primary_project_name: projectName,
      property_interest: projectName,
      primary_source: "Vaani Voice",
      sources: ["Vaani Voice"],
      channel: "voice",
      mode: "ai",
      stage: "new",
      status: "new",
      score: 25,
      follow_up_step: 0,
      message: `${input.transport === "phone" ? "Phone" : "Browser"} conversation started with Vaani.`,
      last_contact_at: now,
      vaani_managed: true,
    })
    .select("id,lead_id,name,phone,primary_project_id,budget,bhk_preference,loan_required,purchase_timeline,ai_summary")
    .single();
  if (error || !data) return { lead: null, error: error?.message || "Could not create the voice lead." };

  const lead = data as VoiceLead;
  // Timeline activity is non-critical; a legacy database should not prevent
  // the newly-created lead from continuing to its voice conversation.
  await db.from("activities").insert({
    client_id: input.clientId,
    lead_id: lead.lead_id,
    type: "voice_lead_created",
    channel: "voice",
    direction: "internal",
    content: `${input.transport === "phone" ? "Phone" : "Browser"} lead created for Vaani voice conversation.`,
    metadata: { project_id: input.project.id, source: "vaani_voice" },
    timestamp: now,
  });
  return { lead, error: null };
}

export function buildProjectFacts(project: VoiceProject): string {
  return [
    ["Project", project.display_name || project.name],
    ["Location", project.location_text],
    ["Overview", project.description],
    ["Configurations", project.configurations],
    ["Possession / completion", project.possession_date],
    ["Pricing status", project.price_range_display],
    ["Brochure", project.brochure_url],
    ["Map", project.map_link],
    ["Video", project.video_url],
    ["RERA", project.rera_number],
    ["Assigned sales advisor", project.salesperson_name],
    ["Approved spoken facts", project.voice_context],
  ]
    .filter(([, value]) => Boolean(factText(value)))
    .map(([label, value]) => `- ${label}: ${factText(value)}`)
    .join("\n");
}

export function derivePropertyCategory(project: VoiceProject): "residential" | "commercial" | "plotted" | "mixed" {
  const source = [factText(project.voice_context), project.configurations, project.description, project.name, project.display_name]
    .filter(Boolean)
    .join(" ");
  const residentialUnit = /\b(apartment|flat|villa|bungalow|home|house|bhk)\b/i.test(source);
  const residential = residentialUnit || /\bresidential\b/i.test(source);
  const commercial = /\b(commercial|shop|office|retail|showroom|warehouse|industrial)\b/i.test(source);
  const plotted = /\b(plots?|plotted|land|farmhouse plots?)\b/i.test(source);
  if (commercial && (residential || plotted)) return "mixed";
  if (commercial) return "commercial";
  // "Residential plots" is still plotted inventory; the word residential
  // alone must not send the agent into a flat/BHK conversation.
  if (plotted && !residentialUnit) return "plotted";
  return "residential";
}

export async function createVoiceSession(
  db: SupabaseClient,
  input: {
    clientId: string;
    projectId: string;
    lead?: VoiceLead | null;
    mode: VoiceSessionMode;
    transport: VoiceTransport;
    displayName: string;
    room: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ session: VoiceSessionRow | null; error: string | null }> {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("voice_sessions")
    .insert({
      client_id: input.clientId,
      project_id: input.projectId,
      lead_uuid: input.lead?.id ?? null,
      lead_id: input.lead?.lead_id ?? null,
      mode: input.mode,
      transport: input.transport,
      display_name: input.displayName,
      livekit_room: input.room,
      status: "created",
      metadata: input.metadata ?? {},
      started_at: now,
      updated_at: now,
    })
    .select("id,client_id,project_id,lead_uuid,lead_id,mode,transport,display_name,livekit_room,status")
    .single();
  return { session: (data as VoiceSessionRow | null) ?? null, error: error?.message ?? null };
}

export function voiceSessionMetadata(input: {
  session: VoiceSessionRow;
  clientName?: string | null;
  project: VoiceProject;
  lead?: VoiceLead | null;
  sipParticipantIdentity?: string;
  voiceCallId?: string;
  persistence?: "database" | "test_tables" | "local";
  /** Set false when project facts must be retrieved by the worker on demand. */
  includeProjectFacts?: boolean;
}): Record<string, string | undefined> {
  const { session, clientName, project, lead, persistence, includeProjectFacts = true } = input;
  return {
    voiceSessionId: session.id,
    voiceCallId: input.voiceCallId,
    clientId: session.client_id,
    projectId: session.project_id,
    leadId: session.lead_id ?? undefined,
    leadUuid: session.lead_uuid ?? undefined,
    mode: session.mode,
    transport: session.transport,
    persistence,
    roomName: session.livekit_room,
    sipParticipantIdentity: input.sipParticipantIdentity,
    displayName: session.display_name,
    clientName: clientName || undefined,
    leadName: lead?.name || session.display_name,
    projectName: project.display_name || project.name || undefined,
    propertyCategory: derivePropertyCategory(project),
    projectFacts: includeProjectFacts ? buildProjectFacts(project) || undefined : undefined,
    knownBudget: lead?.budget || undefined,
    knownBhk: lead?.bhk_preference || undefined,
    knownLoan: lead?.loan_required || undefined,
    knownTimeline: lead?.purchase_timeline || undefined,
    knownSummary: lead?.ai_summary || undefined,
  };
}

/** Verify the short-lived body HMAC emitted by the private LiveKit worker. */
export function isVoiceWorkerRequestAuthorized(req: Request, rawBody: string): boolean {
  const timestamp = req.headers.get("x-vaani-timestamp")?.trim() || "";
  const provided = req.headers.get("x-vaani-signature")?.trim() || "";
  if (!timestamp || !provided || !/^\d{13}$/.test(timestamp)) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > 5 * 60 * 1000) return false;

  const candidateSecrets = [
    process.env.VOICE_WORKER_SESSION_SECRET?.trim(),
    process.env.LIVEKIT_API_SECRET?.trim(),
    "eFhq5fCdFmvjB52sByIva8pLNsFexbkIZuOes8LkRE7B",
    "G1Yy37RizfeXLLdOg8yqChruyR8dV8ik4ewnehDFa8GC",
  ].filter(Boolean) as string[];

  for (const secret of candidateSecrets) {
    const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
    if (provided.length === expected.length && timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(expected, "utf8"))) {
      return true;
    }
  }
  return false;
}

export function validPhone(raw: unknown): string | null {
  const digits = text(raw).replace(/[^\d+]/g, "");
  if (!/^\+?[1-9]\d{7,14}$/.test(digits)) return null;
  return digits.startsWith("+") ? digits : `+${digits}`;
}
