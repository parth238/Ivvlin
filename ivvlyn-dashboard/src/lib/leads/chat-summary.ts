import type { Lead } from "@/lib/types";

export type ChatTurn = {
  kind: "inbound" | "outbound" | string;
  detail: string;
  at?: string;
  label?: string;
};

export type ChatSummaryResult = {
  summary: string;
  insight: string;
  /** Full text for UI */
  full: string;
  /** Short table preview */
  preview: string;
};

const CTWA_HINT =
  /\b(ctwa|click to whatsapp|hi[, ]|hello[, ]|interested in|project details|brochure|video|catalog)\b/i;

/**
 * Build Summary + Insight from the actual conversation transcript.
 * Prefer Claude when ANTHROPIC_API_KEY is set; otherwise analyze the chat turns.
 */
export async function generateLeadChatSummary(opts: {
  lead: Lead;
  turns: ChatTurn[];
}): Promise<ChatSummaryResult> {
  const { lead, turns } = opts;
  const normalized = normalizeTurns(turns);

  const withClaude = await tryClaudeSummary(lead, normalized);
  if (withClaude) return withClaude;

  return buildFromTranscript(lead, normalized);
}

/** Sync fallback for table preview (no network). */
export function leadChatSummaryPreviewFromLead(lead: Lead, maxLen = 78): string {
  if (lead.ai_summary?.trim()) {
    const s = lead.ai_summary.trim();
    if (s.length <= maxLen) return s;
    return s.slice(0, maxLen - 1).trimEnd() + "…";
  }

  const inboundAt = lead.last_customer_message_at || lead.last_reply_at;
  const score = typeof lead.score === "number" ? lead.score : Number(lead.score ?? 0) || 0;
  const project = lead.primary_project_name?.trim() || lead.property_interest?.trim() || "property";
  const stage = String(lead.stage ?? "").toLowerCase();
  const cb = lead.callback_time?.trim();

  let line: string;
  if (cb) {
    line = cb.toLowerCase().includes("pending")
      ? `Discussing ${project} · Callback requested by customer.`
      : `Discussing ${project} · Callback scheduled: ${cb}.`;
  } else if (!inboundAt && score < 30) {
    line = project && project !== "property"
      ? `Initial WhatsApp enquiry on ${project}; no further customer reply yet.`
      : "Initial WhatsApp outreach sent; customer has not replied yet.";
  } else if (stage.includes("site_visit") || stage.includes("visit_")) {
    line = project && project !== "property"
      ? `Site visit path active for ${project}.`
      : "Site visit discussion / booking in progress.";
  } else if (lead.budget?.trim() && lead.bhk_preference?.trim()) {
    line = `Discussing ${project} (${lead.bhk_preference.trim()}) · Budget ${lead.budget.trim()}.`;
  } else if (lead.budget?.trim()) {
    line = `Discussing ${project} · Budget ${lead.budget.trim()}.`;
  } else if (lead.bhk_preference?.trim()) {
    line = `Looking for ${lead.bhk_preference.trim()} at ${project}.`;
  } else if (project && project !== "property") {
    line = `Engaged on ${project}; requirements being qualified.`;
  } else {
    line = "Conversation started; requirements being qualified.";
  }

  if (line.length <= maxLen) return line;
  return line.slice(0, maxLen - 1).trimEnd() + "…";
}

function normalizeTurns(turns: ChatTurn[]): Array<{ role: "customer" | "vaani"; text: string; at?: string }> {
  const out: Array<{ role: "customer" | "vaani"; text: string; at?: string }> = [];
  for (const t of turns) {
    const text = String(t.detail ?? "").trim().replace(/\s+/g, " ");
    if (!text || text.length < 2) continue;
    if (isNoise(text)) continue;
    const role = t.kind === "inbound" ? "customer" : "vaani";
    out.push({ role, text, at: t.at });
  }
  out.sort((a, b) => {
    const at = a.at ? new Date(a.at).getTime() : 0;
    const bt = b.at ? new Date(b.at).getTime() : 0;
    return at - bt;
  });
  return out;
}

/** Ignore CTWA "hi" / one-word pings — not real engagement. */
function isSubstantiveCustomerReply(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (t.length < 12) return false;
  if (
    /^(hi+|hello|hey|namaste|ok|okay|yes|no|hmm+|hii+|interested|info|details|price)\.?!?$/i.test(
      t,
    )
  ) {
    return false;
  }
  // Pure greeting + project name still counts as thin CTWA ping
  if (/^(hi+|hello|hey)[,!]?\s+[a-z0-9 .'-]{0,40}$/i.test(t) && t.length < 50) return false;
  return true;
}

function isNoise(text: string): boolean {
  const t = text.toLowerCase();
  if (/^\[internal|^system:|^debug/i.test(t)) return true;
  if (t.length < 3) return true;
  return false;
}

function buildFromTranscript(
  lead: Lead,
  turns: Array<{ role: "customer" | "vaani"; text: string }>,
): ChatSummaryResult {
  const customer = turns.filter((t) => t.role === "customer");
  const substantiveCustomer = customer.filter((t) => isSubstantiveCustomerReply(t.text));
  const vaani = turns.filter((t) => t.role === "vaani");
  const customerText = substantiveCustomer.map((t) => t.text).join(" ");
  const vaaniText = vaani.map((t) => t.text).join(" ");
  const allCustomer = customerText.toLowerCase();

  const project =
    lead.primary_project_name?.trim() ||
    lead.property_interest?.trim() ||
    detectProjectMention(allCustomer + " " + vaaniText.toLowerCase());
  const budget = lead.budget?.trim() || detectBudget(allCustomer);
  const bhk = lead.bhk_preference?.trim() || detectBhk(allCustomer);
  const location = lead.location_preference?.trim() || detectLocation(allCustomer);
  const stage = String(lead.stage ?? "").toLowerCase();
  const score = typeof lead.score === "number" ? lead.score : Number(lead.score ?? 0) || 0;
  const hasVisit =
    stage.includes("site_visit") ||
    stage.includes("visit_scheduled") ||
    stage.includes("visited") ||
    /site visit|visit book|visit schedule/i.test(allCustomer);

  const noCustomerReply = substantiveCustomer.length === 0;
  const onlyFirstTouch =
    noCustomerReply &&
    (vaani.length > 0 ||
      Boolean(lead.message) ||
      CTWA_HINT.test(String(lead.message ?? "")) ||
      score < 30 ||
      !lead.last_customer_message_at);

  // —— Cold / CTWA / no substantive reply ——
  if (onlyFirstTouch || (noCustomerReply && score < 30)) {
    const whatShared = project
      ? `project details for ${project}`
      : /brochure|catalog|video|project/i.test(vaaniText)
        ? "project details"
        : "basic project information";

    const summary =
      `Lead initiated contact through WhatsApp by requesting project details. ` +
      `Basic information (${whatShared}) was shared, but the customer did not respond further.`;

    const insight =
      `Lead has not engaged beyond the initial enquiry. ` +
      `Re-establish contact to understand their requirement and qualify interest` +
      (project ? ` in ${project}` : "") +
      `.`;

    return formatResult(summary, insight);
  }

  // —— Has some customer chat ——
  const asked = detectAskedTopics(allCustomer);
  const summaryParts: string[] = [];

  const who = lead.name?.trim()?.split(/\s+/)[0] || "Lead";
  const looking: string[] = [];
  if (bhk) looking.push(normalizeBhk(bhk));
  if (project) looking.push(`at ${project}`);
  if (location) looking.push(`near ${location}`);

  if (looking.length) {
    summaryParts.push(
      `${who} engaged on WhatsApp about ${joinNatural(looking)}.` +
        (/invest/i.test(allCustomer) ? " Interest appears investment-led." : ""),
    );
  } else {
    summaryParts.push(`${who} replied on WhatsApp after the initial outreach.`);
  }

  if (asked.length) {
    summaryParts.push(`They asked about ${joinNatural(asked)}.`);
  }

  // What Vaani already shared (from outbound, but stated as facts not quotes)
  const shared: string[] = [];
  if (/brochure|pdf|catalog/i.test(vaaniText)) shared.push("brochure");
  if (/video|youtube|youtu\.be/i.test(vaaniText)) shared.push("project video");
  if (/map|location|google\.com\/maps/i.test(vaaniText)) shared.push("location/map");
  if (/site visit|visit/i.test(vaaniText) && hasVisit) shared.push("site visit options");
  if (shared.length) {
    summaryParts.push(`${capitalize(joinNatural(shared))} ${shared.length === 1 ? "was" : "were"} shared in the chat.`);
  }

  if (budget) summaryParts.push(`Budget noted: ${budget}.`);
  else if (/budget|price|kitna|lakh|cr\b/i.test(allCustomer)) {
    summaryParts.push("Pricing came up, but a clear budget was not confirmed.");
  } else {
    summaryParts.push("Budget was not confirmed.");
  }

  if (stage.includes("no_show")) {
    summaryParts.push("A site visit was marked as no-show.");
  } else if (hasVisit) {
    summaryParts.push("Site visit discussion progressed toward booking.");
  } else if (/site visit|dekhne|visit kab/i.test(allCustomer)) {
    summaryParts.push("They showed interest in a site visit but did not lock a slot.");
  }

  if (lead.mode === "human") {
    summaryParts.push("Conversation is currently with a human agent.");
  }

  if (customer.length === 1 && customer[0] && customer[0].text.length < 40) {
    summaryParts.push("Customer replies so far are very brief.");
  }

  const summary = summaryParts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

  const insight = buildInsightFromState({
    who,
    project,
    budget,
    score,
    hasVisit,
    noShow: stage.includes("no_show"),
    asked,
    customerReplies: substantiveCustomer.length,
    human: lead.mode === "human",
  });

  return formatResult(summary, insight);
}

function buildInsightFromState(s: {
  who: string;
  project: string | null;
  budget: string | null;
  score: number;
  hasVisit: boolean;
  noShow: boolean;
  asked: string[];
  customerReplies: number;
  human: boolean;
}): string {
  const bits: string[] = [];

  if (s.noShow) {
    bits.push(`${s.who} went cold after a missed site visit`);
  } else if (s.hasVisit) {
    bits.push(`${s.who} is further along with a site visit in play`);
  } else if (s.score >= 70 || s.asked.length >= 2) {
    bits.push(`${s.who} shows genuine interest based on the questions asked`);
  } else if (s.customerReplies >= 1 && s.score >= 30) {
    bits.push(`${s.who} is exploring but not fully qualified yet`);
  } else {
    bits.push(`${s.who} has only light engagement so far`);
  }

  if (s.project) bits.push(`Conversation is centered on ${s.project}`);
  if (!s.budget) bits.push("budget is still unknown");
  else bits.push(`budget is known (${s.budget})`);

  const actions: string[] = [];
  if (s.human) actions.push("continue human handling and close next steps");
  if (s.noShow) actions.push("rebook the visit quickly");
  else if (s.hasVisit) actions.push("confirm visit details and send the map");
  else actions.push("nudge for a site visit");
  if (!s.budget) actions.push("confirm budget");
  if (s.asked.includes("a callback")) actions.push("call them back");

  const uniq = [...new Set(actions)].slice(0, 3);
  return `${bits.join(". ")}. Salesperson should ${joinNatural(uniq)}.`;
}

function formatResult(summary: string, insight: string): ChatSummaryResult {
  const full = `Summary:\n${summary}\n\nInsight:\n${insight}`;
  const preview =
    summary.length > 78 ? summary.slice(0, 77).trimEnd() + "…" : summary;
  return { summary, insight, full, preview };
}

async function tryClaudeSummary(
  lead: Lead,
  turns: Array<{ role: "customer" | "vaani"; text: string }>,
): Promise<ChatSummaryResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;

  const transcript = turns
    .slice(-40)
    .map((t) => `${t.role === "customer" ? "Customer" : "Vaani"}: ${t.text.slice(0, 400)}`)
    .join("\n");

  const meta = [
    `Name: ${lead.name ?? "Unknown"}`,
    `Project: ${lead.primary_project_name || lead.property_interest || "—"}`,
    `Budget: ${lead.budget || "—"}`,
    `BHK: ${lead.bhk_preference || "—"}`,
    `Location: ${lead.location_preference || "—"}`,
    `Stage: ${lead.stage || "—"}`,
    `Score: ${lead.score ?? 0}`,
    `Customer replies in transcript: ${turns.filter((t) => t.role === "customer").length}`,
  ].join("\n");

  const prompt = `You are a sales CRM assistant for real estate WhatsApp chats (Vaani).

Read the lead meta and transcript. Write a UNIQUE summary for THIS lead only — do not use generic filler that could apply to every lead.

Rules:
- If the customer never replied (0 customer messages), say they only initiated / received initial WhatsApp project details (CTWA) and did not respond further.
- Do NOT paste raw chat lines.
- Do NOT invent budget, BHK, visit, or location that are not in meta or transcript.
- Insight must follow from the summary and give a concrete salesperson next step.

Return exactly this format:
Summary:
<2-4 sentences>

Insight:
<2 sentences>

Lead meta:
${meta}

Transcript:
${transcript || "(no messages — treat as cold / no reply after initial outreach)"}`;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_SUMMARY_MODEL || "claude-haiku-4-5-20251001",
        max_tokens: 400,
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = json.content?.map((c) => c.text ?? "").join("\n").trim() || "";
    if (!text) return null;

    const summaryMatch = text.match(/Summary:\s*([\s\S]*?)(?:\n\s*Insight:|$)/i);
    const insightMatch = text.match(/Insight:\s*([\s\S]*?)$/i);
    const summary = (summaryMatch?.[1] || text).trim().replace(/\s+/g, " ");
    const insight = (insightMatch?.[1] || "").trim().replace(/\s+/g, " ");
    if (!summary) return null;
    return formatResult(
      summary,
      insight || "Qualify the lead further and confirm next steps.",
    );
  } catch {
    return null;
  }
}

function detectAskedTopics(text: string): string[] {
  const asked: string[] = [];
  if (/possess|ready to move|rera|completion/i.test(text)) asked.push("possession date");
  if (/amenit|clubhouse|gym|pool|parking/i.test(text)) asked.push("amenities");
  if (/price|pricing|cost|rate|kitne|budget/i.test(text)) asked.push("pricing");
  if (/site visit|visit kar|dekhne|visit kab/i.test(text)) asked.push("site visit availability");
  if (/brochure|pdf|layout|floor plan|catalog/i.test(text)) asked.push("brochure / layout");
  if (/location|map|near|connectivity|kahan/i.test(text)) asked.push("location");
  if (/payment|emi|loan|token/i.test(text)) asked.push("payment plan");
  if (/callback|call back|call me|shaam|phone kar/i.test(text)) asked.push("a callback");
  return asked;
}

function detectBudget(text: string): string | null {
  const m =
    text.match(/\b(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|l)\b/i) ||
    text.match(/budget\s*(?:is|of|:)?\s*([₹]?\s*\d[\d,]*(?:\.\d+)?\s*(?:cr|crore|lakh|lac)?)/i);
  return m ? m[0]!.replace(/\s+/g, " ").trim() : null;
}

function detectBhk(text: string): string | null {
  const m = text.match(/\b([1-5]\s*\.?\s*5?)\s*bhk\b/i);
  return m ? `${m[1]!.replace(/\s+/g, "")} BHK` : null;
}

function detectLocation(text: string): string | null {
  const places = [
    "hinjewadi",
    "wakad",
    "baner",
    "balewadi",
    "bavdhan",
    "kharadi",
    "viman nagar",
    "hadapsar",
    "pimpri",
    "chinchwad",
    "ravet",
    "punawale",
    "tathawade",
    "aundh",
    "pune",
  ];
  for (const p of places) {
    if (text.includes(p)) {
      return p
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }
  }
  return null;
}

function detectProjectMention(text: string): string | null {
  const projects = [
    "one street",
    "marina",
    "miracle",
    "virasat",
    "riyasat",
    "maharaja",
    "oracle",
    "luxuria",
  ];
  for (const p of projects) {
    if (text.includes(p)) {
      return p
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }
  }
  return null;
}

function normalizeBhk(bhk: string): string {
  const m = bhk.match(/([1-5]\.?\d?)/);
  return m ? `${m[1]} BHK` : bhk;
}

function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
