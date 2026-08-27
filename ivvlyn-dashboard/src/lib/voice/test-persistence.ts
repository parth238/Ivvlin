import type { SupabaseClient } from "@supabase/supabase-js";
import type { VoiceLead, VoiceProject, VoiceTransport } from "@/lib/voice/livekit-session";
import { validPhone } from "@/lib/voice/livekit-session";

export const VAANI_TEST_CLIENT_ID = "11998e9d-76c8-446c-bfb1-0801d705df87";
export const VAANI_TEST_BUSINESS_NAME = "Aakash Greens";

const projectFields = [
  "id",
  "client_id",
  "name",
  "display_name",
  "location_text",
  "description",
  "configurations",
  "possession_date",
  "price_range_display",
  "brochure_url",
  "map_link",
  "video_url",
  "rera_number",
  "salesperson_name",
  "salesperson_phone",
  "voice_context",
].join(",");

const leadFields = [
  "id",
  "ivvlin_lead_id",
  "name",
  "phone",
  "primary_project_id",
  "budget",
  "bhk_preference",
  "loan_required",
  "purchase_timeline",
  "ai_summary",
].join(",");

type TestLeadRow = Omit<VoiceLead, "lead_id"> & { ivvlin_lead_id: string };

function mapLead(row: TestLeadRow): VoiceLead {
  return { ...row, lead_id: row.ivvlin_lead_id };
}

function newLeadReference(): string {
  return `L-VOICE-${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

/** Read the one approved plot project for this isolated Aakash Greens test campaign. */
export async function loadVaaniTestProject(
  db: SupabaseClient,
): Promise<{ project: VoiceProject | null; error: string | null }> {
  const { data, error } = await db
    .from("projects")
    .select(projectFields)
    .eq("client_id", VAANI_TEST_CLIENT_ID)
    .eq("is_active", true)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  return {
    project: (data as VoiceProject | null) ?? null,
    error: error?.message ?? (!data ? "No active Aakash Greens project is configured." : null),
  };
}

/** Create or reuse a contact only in leads_test; production leads is never touched. */
export async function createOrReuseVaaniTestLead(
  db: SupabaseClient,
  input: { name: string; phone: string; project: VoiceProject; transport: VoiceTransport },
): Promise<{ lead: VoiceLead | null; error: string | null }> {
  const name = input.name.trim().slice(0, 120);
  const phone = validPhone(input.phone);
  if (!name) return { lead: null, error: "Enter the contact name." };
  if (!phone) return { lead: null, error: "Use an E.164 phone number, for example +919876543210." };

  const { data: existing, error: lookupError } = await db
    .from("leads_test")
    .select(leadFields)
    .eq("client_id", VAANI_TEST_CLIENT_ID)
    .eq("phone", phone)
    .limit(1)
    .maybeSingle();
  if (lookupError) return { lead: null, error: lookupError.message };

  const now = new Date().toISOString();
  if (existing) {
    const { data, error } = await db
      .from("leads_test")
      .update({
        name,
        primary_project_id: input.project.id,
        primary_project_name: input.project.display_name || input.project.name || VAANI_TEST_BUSINESS_NAME,
        property_category: "plot",
        last_contact_at: now,
        message: `${input.transport === "phone" ? "Phone" : "Browser"} conversation completed with Vaani.`,
      })
      .eq("id", (existing as unknown as TestLeadRow).id)
      .eq("client_id", VAANI_TEST_CLIENT_ID)
      .select(leadFields)
      .single();
    return { lead: data ? mapLead(data as unknown as TestLeadRow) : null, error: error?.message ?? null };
  }

  const id = crypto.randomUUID();
  const { data, error } = await db
    .from("leads_test")
    .insert({
      id,
      ivvlin_lead_id: newLeadReference(),
      client_id: VAANI_TEST_CLIENT_ID,
      name,
      phone,
      primary_project_id: input.project.id,
      primary_project_name: input.project.display_name || input.project.name || VAANI_TEST_BUSINESS_NAME,
      property_category: "plot",
      primary_source: "Vaani Voice",
      sources: ["Vaani Voice"],
      channel: "voice",
      mode: "ai",
      stage: "new",
      status: "new",
      priority: "medium",
      score: 25,
      follow_up_step: 0,
      inbox_status: "open",
      inbox_starred: false,
      sla_target_minutes: 30,
      message: `${input.transport === "phone" ? "Phone" : "Browser"} conversation completed with Vaani.`,
      last_contact_at: now,
      vaani_managed: true,
    })
    .select(leadFields)
    .single();
  return { lead: data ? mapLead(data as unknown as TestLeadRow) : null, error: error?.message ?? null };
}

/** Start the transcript container only in voice_calls. */
export async function createVaaniTestVoiceCall(
  db: SupabaseClient,
  input: { contactName: string; phone: string; project: VoiceProject; room: string; transport: VoiceTransport },
): Promise<{ id: string | null; error: string | null }> {
  const contactName = input.contactName.trim().slice(0, 120);
  const phone = validPhone(input.phone);
  if (!contactName || !phone) return { id: null, error: "A valid contact name and E.164 phone are required." };
  const id = crypto.randomUUID();
  const { error } = await db.from("voice_calls").insert({
    id,
    client_id: VAANI_TEST_CLIENT_ID,
    // The lead is intentionally created only when the conversation ends.
    lead_id: null,
    project_id: input.project.id,
    provider_call_id: input.room,
    status: "started",
    transcript: "",
    metadata: {
      transport: input.transport,
      source: "vaani_voice",
      room: input.room,
      contact_name: contactName,
      contact_phone: phone,
      lead_creation: "deferred_until_call_end",
    },
  });
  return { id: error ? null : id, error: error?.message ?? null };
}
