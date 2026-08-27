import type { Lead } from "@/lib/types";
import { leadIsSiteVisitBucket } from "@/lib/dashboard/pipeline-buckets";

export type FollowupStageLabel = "No" | "Yes" | "Done";
export type EngagementLabel = "Active" | "Inactive";

const ACTIVE_MS = 7 * 24 * 60 * 60 * 1000;

export function leadLastActivityIso(lead: Lead): string | null {
  return (
    lead.last_customer_message_at ??
    lead.last_reply_at ??
    lead.last_contact ??
    lead.created_at ??
    null
  );
}

export function leadEngagementLabel(lead: Lead, now = Date.now()): EngagementLabel {
  const at = leadLastActivityIso(lead);
  if (!at) return "Inactive";
  const ms = new Date(at).getTime();
  if (Number.isNaN(ms)) return "Inactive";
  return now - ms <= ACTIVE_MS ? "Active" : "Inactive";
}

export function leadFollowupStageLabel(lead: Lead): FollowupStageLabel {
  const step =
    typeof lead.follow_up_step === "number" && !Number.isNaN(lead.follow_up_step)
      ? lead.follow_up_step
      : Number(lead.follow_up_step ?? 0);
  if (step >= 7) return "Done";
  if (step >= 1) return "Yes";
  return "No";
}

/** Probability a lead is interested / can book a site visit (0–100). */
export function leadVisitProbability(
  lead: Lead,
  siteVisitLeadIds: Set<string>,
): number {
  const score = typeof lead.score === "number" ? lead.score : Number(lead.score ?? 0) || 0;
  let p = Math.min(92, Math.max(8, Math.round(score)));
  const stage = String(lead.stage ?? "").toLowerCase();

  if (leadIsSiteVisitBucket(lead.lead_id, lead.stage, lead.status, siteVisitLeadIds)) {
    if (stage.includes("completed") || stage === "visited") return 96;
    if (stage.includes("no_show")) return Math.max(p, 55);
    return Math.max(p, 88);
  }
  if (stage.includes("negotiat") || stage === "interested") p = Math.max(p, 72);
  if (stage === "qualified" || stage === "configuration_sent") p = Math.max(p, 58);
  if (String(lead.budget ?? "").trim()) p = Math.min(95, p + 5);
  return Math.min(95, p);
}

export function leadNextAction(
  lead: Lead,
  siteVisitLeadIds: Set<string>,
): string {
  if (lead.mode === "human") return "Human takeover";
  const stage = String(lead.stage ?? "").toLowerCase();
  const hasVisit = leadIsSiteVisitBucket(lead.lead_id, lead.stage, lead.status, siteVisitLeadIds);

  if (hasVisit) {
    if (stage.includes("completed") || stage === "visited") return "Post-visit follow-up";
    if (stage.includes("no_show")) return "Reschedule visit";
    return "Confirm visit";
  }
  if (stage.includes("negotiat")) return "Close / negotiate";
  const score = typeof lead.score === "number" ? lead.score : 0;
  if (score >= 70) return "Push site visit";
  if (score >= 30) return "Qualify budget";
  if (leadFollowupStageLabel(lead) === "Yes") return "Continue nurture";
  if (stage === "new" || stage === "contacted" || stage === "intro_sent") return "First response";
  return "Follow up";
}

/**
 * Re-engaged: received follow-up sequence and customer became active again
 * (customer reply after the lead was already in the system for a day+).
 */
export function leadIsReEngaged(lead: Lead): boolean {
  const step =
    typeof lead.follow_up_step === "number" && !Number.isNaN(lead.follow_up_step)
      ? lead.follow_up_step
      : Number(lead.follow_up_step ?? 0);
  if (step < 1) return false;

  const created = lead.created_at ? new Date(lead.created_at).getTime() : 0;
  // Customer message only — last_reply_at can be Vaani/system and inflate re-engaged.
  const replied = lead.last_customer_message_at
    ? new Date(lead.last_customer_message_at).getTime()
    : 0;
  if (!created || !replied || Number.isNaN(created) || Number.isNaN(replied)) return false;

  const dayMs = 24 * 60 * 60 * 1000;
  return replied > created + dayMs;
}

export function leadChatSummary(lead: Lead): string {
  return leadChatSummaryFull(lead);
}

/** Short one-line preview for the table cell. */
export function leadChatSummaryPreview(lead: Lead, maxLen = 72): string {
  const narrative = buildNarrativeSummary(lead, [], false);
  const firstLine = narrative.split("\n")[0]?.trim() || narrative;
  if (firstLine.length <= maxLen) return firstLine;
  return firstLine.slice(0, maxLen - 1).trimEnd() + "…";
}

/** Full narrative summary (no raw chat dump). */
export function leadChatSummaryFull(lead: Lead): string {
  return buildNarrativeSummary(lead, [], false);
}

type TimelineBit = { kind: string; label: string; detail: string };

/** Build a narrative chat summary + insight from lead fields and conversation topics. */
export function buildChatSummaryFromTimeline(lead: Lead, items: TimelineBit[]): string {
  return buildNarrativeSummary(lead, items, true);
}

function buildNarrativeSummary(
  lead: Lead,
  items: TimelineBit[],
  hasTimeline: boolean,
): string {
  // Only customer (inbound) text drives topic detection — Vaani outbound templates
  // always mention brochure/visit/budget and made every insight look identical.
  const inbound = items
    .filter((i) => i.kind === "inbound")
    .map((i) => String(i.detail ?? "").trim())
    .filter(Boolean);
  const customerText = inbound.join(" ").toLowerCase();
  const seedText = [
    customerText,
    String(lead.message ?? "").toLowerCase(),
    String(lead.owner_summary ?? "").toLowerCase(),
  ]
    .filter(Boolean)
    .join(" ");

  const project =
    lead.primary_project_name?.trim() || lead.property_interest?.trim() || null;
  const bhk = lead.bhk_preference?.trim() || detectBhk(seedText);
  const location = lead.location_preference?.trim() || detectLocation(seedText);
  const budget = lead.budget?.trim() || null;
  const stage = String(lead.stage ?? "").toLowerCase();
  const score = typeof lead.score === "number" ? lead.score : Number(lead.score ?? 0) || 0;
  const topics = detectTopics(seedText);
  const hasVisitBooked =
    stage.includes("site_visit") ||
    stage.includes("visit_scheduled") ||
    stage.includes("visited") ||
    stage.includes("visit_booked") ||
    topics.has("site_visit_booked");
  const noShow = stage.includes("no_show");
  const fu =
    typeof lead.follow_up_step === "number" && !Number.isNaN(lead.follow_up_step)
      ? lead.follow_up_step
      : Number(lead.follow_up_step ?? 0);

  const sentences: string[] = [];
  const who = lead.name?.trim() ? lead.name.trim().split(/\s+/)[0] : "Customer";

  const intentBits: string[] = [];
  if (bhk) intentBits.push(`a ${normalizeBhk(bhk)} apartment`);
  else intentBits.push("a property");
  if (project) intentBits.push(`in ${project}`);
  if (location) intentBits.push(`near ${location}`);

  if (project || bhk || location || budget || inbound.length > 0) {
    let open = `${who} is looking for ${intentBits.join(" ")}`;
    if (/invest/i.test(seedText)) open += " for investment";
    else if (/self|own stay|khud|family|end use/i.test(seedText)) open += " for self-use";
    open += ".";
    sentences.push(open);
  } else {
    sentences.push(
      `${who} started chatting with Vaani but has not shared clear buying requirements yet.`,
    );
  }

  const asked: string[] = [];
  if (topics.has("possession")) asked.push("possession date");
  if (topics.has("amenities")) asked.push("amenities");
  if (topics.has("price") || topics.has("budget_ask")) asked.push("pricing");
  if (topics.has("site_visit") || topics.has("site_visit_booked")) asked.push("site visit availability");
  if (topics.has("brochure")) asked.push("brochure details");
  if (topics.has("location_ask")) asked.push("location / connectivity");
  if (topics.has("payment")) asked.push("payment plan");
  if (topics.has("callback")) asked.push("a callback");

  if (asked.length) {
    sentences.push(`They asked about ${joinNatural(asked)}.`);
  } else if (hasTimeline && inbound.length === 0) {
    sentences.push("Vaani messaged them; no detailed customer reply is available yet.");
  } else if (inbound.length > 0) {
    sentences.push("They replied, but did not clearly confirm configuration or visit preference.");
  }

  if (budget) sentences.push(`Budget shared: ${budget}.`);
  else sentences.push("Budget has not been confirmed.");

  if (noShow) sentences.push("A site visit was marked as no-show.");
  else if (hasVisitBooked) sentences.push("A site visit is booked or in progress.");
  else if (topics.has("site_visit")) {
    sentences.push("They showed interest in a site visit but have not locked a slot.");
  }

  if (topics.has("callback")) sentences.push("They asked for a callback later.");
  if (lead.mode === "human") sentences.push("Chat is on human takeover.");
  if (fu >= 1 && fu < 7) sentences.push(`Follow-up sequence is active (step ${fu}).`);
  if (fu >= 7) sentences.push("Follow-up sequence is complete.");

  const summaryBody = sentences.join(" ");

  // Per-lead insight — vary by stage, score, project, budget, visit.
  const insight = buildInsight({
    who,
    project,
    budget,
    score,
    stage,
    hasVisitBooked,
    noShow,
    asked,
    inboundCount: inbound.length,
    fu,
    mode: lead.mode,
  });

  return `${summaryBody}\n\n${insight}`;
}

function buildInsight(input: {
  who: string;
  project: string | null;
  budget: string | null;
  score: number;
  stage: string;
  hasVisitBooked: boolean;
  noShow: boolean;
  asked: string[];
  inboundCount: number;
  fu: number;
  mode: string;
}): string {
  const {
    who,
    project,
    budget,
    score,
    stage,
    hasVisitBooked,
    noShow,
    asked,
    inboundCount,
    fu,
    mode,
  } = input;

  const interest =
    score >= 70
      ? "strong interest"
      : score >= 30
        ? "moderate interest"
        : inboundCount > 0
          ? "early interest"
          : "low engagement so far";

  const focus = project ? ` on ${project}` : "";
  let head = `Insight: ${who} shows ${interest}${focus}`;

  if (noShow) head += ", but missed a scheduled visit";
  else if (hasVisitBooked) head += ", with a site visit already in motion";
  else if (asked.length >= 2) head += ", based on specific questions in chat";
  else if (stage.includes("qualified") || stage.includes("negotiat")) head += " and is further along in the funnel";
  head += ".";

  const actions: string[] = [];
  if (mode === "human") actions.push("continue the human conversation and close next steps");
  if (noShow) actions.push("rebook the site visit quickly");
  else if (hasVisitBooked) actions.push("confirm the visit time and send location/map");
  else actions.push("push for a site visit slot");

  if (!budget) actions.push("confirm budget");
  else actions.push(`align inventory to budget (${budget})`);

  if (fu >= 1 && fu < 7 && inboundCount === 0) actions.push("keep nurture short — wait for a real reply");
  if (asked.includes("a callback")) actions.push("call them back as requested");

  // Deduplicate while preserving order
  const uniq = [...new Set(actions)];
  return `${head} Salesperson should ${joinNatural(uniq.slice(0, 3))}.`;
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

function detectBhk(text: string): string | null {
  const m = text.match(/\b([1-5]\s*\.?\s*5?)\s*bhk\b/i) || text.match(/\b([1-5])\s*b\s*h\s*k\b/i);
  if (!m) return null;
  return `${m[1]!.replace(/\s+/g, "")} BHK`;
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
    "magarpatta",
    "kalyani nagar",
    "koregaon park",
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

function detectTopics(text: string): Set<string> {
  const topics = new Set<string>();
  if (!text.trim()) return topics;
  if (/possess|ready to move|rera|completion|delivery date/i.test(text)) topics.add("possession");
  if (/amenit|clubhouse|gym|pool|garden|parking/i.test(text)) topics.add("amenities");
  if (/\bbudget\b|kitna|mera budget|budget hai/i.test(text)) topics.add("budget_ask");
  if (/price|pricing|cost|rate|kitne|lakh|lac|\bcr\b/i.test(text)) topics.add("price");
  if (/site visit|sitevisit|visit kar|dekhne|inspection|schedule.*visit|book.*visit|visit kab/i.test(text)) {
    topics.add("site_visit");
  }
  if (/visit (booked|confirm|scheduled)|scheduled.*visit|visit ho gaya/i.test(text)) {
    topics.add("site_visit_booked");
  }
  if (/brochure|pdf|catalogue|catalog|layout|floor plan/i.test(text)) topics.add("brochure");
  if (/location|map|near|connectivity|highway|metro|kahan hai/i.test(text)) topics.add("location_ask");
  if (/payment|emi|loan|down payment|token/i.test(text)) topics.add("payment");
  if (/callback|call back|call me|evening|shaam|phone kar|call kar/i.test(text)) topics.add("callback");
  return topics;
}

export function resolveAssignedSalesperson(
  lead: Lead,
  projectSalespersonByName: Map<string, string>,
): string {
  const fromLead = String(lead.primary_salesperson_name ?? "").trim();
  if (fromLead) return fromLead;

  const assigned = String(lead.assigned_to ?? "").trim();
  if (assigned && !/^\+?\d[\d\s-]{6,}$/.test(assigned)) return assigned;

  const project =
    lead.primary_project_name?.trim() ||
    lead.property_interest?.trim() ||
    "";
  if (project) {
    const direct = projectSalespersonByName.get(project.toLowerCase());
    if (direct) return direct;
    for (const [key, name] of projectSalespersonByName) {
      if (project.toLowerCase().includes(key) || key.includes(project.toLowerCase())) {
        return name;
      }
    }
  }
  return "—";
}

export function resolveLeadProjectName(lead: {
  primary_project_name?: string | null;
  property_interest?: string | null;
  ad_project?: string | null;
}): string {
  const raw = [lead.primary_project_name, lead.property_interest, lead.ad_project]
    .map((v) => String(v ?? "").trim())
    .find((v) => v && !/^yes$/i.test(v) && v.toLowerCase() !== "n/a");
  if (!raw) return "—";
  return canonicalizeProjectLabel(raw) || raw;
}

const PROJECT_ALIASES: Array<{ re: RegExp; label: string }> = [
  { re: /\bbroker/i, label: "Brokers Form" },
  { re: /riyasat/i, label: "Riyasat Mahal" },
  { re: /maharaja|king.?estate/i, label: "Maharaja" },
  { re: /oracle/i, label: "Oracle City" },
  { re: /luxuria|british.?grand/i, label: "Luxuria B" },
  { re: /grand.?virasat|\bvirasat\b/i, label: "Virasat A" },
  { re: /one.?street|onestreet|\bsos\b/i, label: "One Street" },
  { re: /marina/i, label: "Marina" },
  { re: /miracle/i, label: "Miracle" },
];

export function canonicalizeProjectLabel(value: string): string | null {
  const s = value.trim();
  if (!s || /^yes$/i.test(s)) return null;
  for (const { re, label } of PROJECT_ALIASES) {
    if (re.test(s)) return label;
  }
  // Already a known display name
  const known = new Set([
    "Brokers Form",
    "Riyasat Mahal",
    "Maharaja",
    "Oracle City",
    "Luxuria B",
    "Virasat A",
    "One Street",
    "Marina",
    "Miracle",
  ]);
  if (known.has(s)) return s;
  return null;
}

export function formatSiteVisitCell(
  lead: Lead,
  visitByLeadId: Map<string, { scheduled_at: string; status: string | null }>,
  siteVisitLeadIds: Set<string>,
): string {
  const visit =
    visitByLeadId.get(lead.lead_id) ||
    (lead.id ? visitByLeadId.get(lead.id) : undefined);

  if (visit?.scheduled_at) {
    const d = new Date(visit.scheduled_at);
    const date = Number.isNaN(d.getTime())
      ? visit.scheduled_at.slice(0, 10)
      : d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
    const st = String(visit.status ?? "").trim().replace(/_/g, " ");
    if (st && st.toLowerCase() !== "scheduled") return `${date} · ${st}`;
    return date;
  }

  const stage = String(lead.stage ?? "").toLowerCase();
  const inBucket = leadIsSiteVisitBucket(lead.lead_id, lead.stage, lead.status, siteVisitLeadIds);

  if (inBucket || stage.includes("site_visit") || stage.includes("visit_")) {
    if (stage.includes("no_show")) return "No show";
    if (stage.includes("completed") || stage === "visited") return "Completed";
    if (lead.visit_date) {
      return lead.visit_time ? `${lead.visit_date} ${lead.visit_time}` : lead.visit_date;
    }
    return "Confirmed";
  }

  return "—";
}

/** Standardize any budget expression into universal Indian real estate notation (₹X Cr, ₹Y L). */
export function normalizeBudget(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text || text === "—" || text === "-" || text.toLowerCase() === "null") return null;

  // Under X Cr / Lakh
  const underMatch = text.match(/under\s+(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\b/i);
  if (underMatch) {
    const num = parseFloat(underMatch[1]);
    const unit = /cr/i.test(underMatch[2]) ? "Cr" : "L";
    return `Under ₹${num} ${unit}`;
  }

  // Around / Approx X Cr / Lakh
  const approxMatch = text.match(/(?:around|approx|karib|lagbhag)\s+(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\b/i);
  if (approxMatch) {
    const num = parseFloat(approxMatch[1]);
    const unit = /cr/i.test(approxMatch[2]) ? "Cr" : "L";
    return `~₹${num} ${unit}`;
  }

  // Ranges: "40-50 lakhs", "1-1.5 cr", "40 to 50 lac"
  const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:[-/–to]+|se)\s*(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\b/i);
  if (rangeMatch) {
    const min = parseFloat(rangeMatch[1]);
    const max = parseFloat(rangeMatch[2]);
    const unit = /cr/i.test(rangeMatch[3]) ? "Cr" : "L";
    return `₹${min} - ${max} ${unit}`;
  }

  // Range across units: "80L - 1.2 Cr"
  const multiRangeMatch = text.match(/(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\s*(?:[-/–to]+|se)\s*(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\b/i);
  if (multiRangeMatch) {
    const min = parseFloat(multiRangeMatch[1]);
    const minUnit = /cr/i.test(multiRangeMatch[2]) ? "Cr" : "L";
    const max = parseFloat(multiRangeMatch[3]);
    const maxUnit = /cr/i.test(multiRangeMatch[4]) ? "Cr" : "L";
    return `₹${min} ${minUnit} - ₹${max} ${maxUnit}`;
  }

  // Single value: "1 crore", "1cr", "1.5 cr", "50 lakh", "50L", "80 lac", "100 lakh"
  const singleMatch = text.match(/(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|lakhs|l)\b/i);
  if (singleMatch) {
    let num = parseFloat(singleMatch[1]);
    let unit = /cr/i.test(singleMatch[2]) ? "Cr" : "L";
    if (unit === "L" && num >= 100) {
      num = num / 100;
      unit = "Cr";
    }
    return `₹${num} ${unit}`;
  }

  // Digits with rupees: "5000000" -> "₹50 L", "10000000" -> "₹1 Cr"
  const plainDigits = text.replace(/,/g, "").match(/\b(\d{5,9})\b/);
  if (plainDigits) {
    const val = parseInt(plainDigits[1], 10);
    if (val >= 10000000) {
      const cr = (val / 10000000).toFixed(val % 10000000 === 0 ? 0 : 2);
      return `₹${cr} Cr`;
    }
    if (val >= 100000) {
      const l = (val / 100000).toFixed(val % 100000 === 0 ? 0 : 2);
      return `₹${l} L`;
    }
  }

  return text;
}

export function formatBudgetDisplay(raw: string | null | undefined): string {
  const norm = normalizeBudget(raw);
  return norm || "—";
}

/** Formats an ISO string or raw date text into a clean uniform display (e.g. 22 Aug 2026, 5:00 PM). */
export function formatUniformDateTime(isoOrText: string | null | undefined): string | null {
  if (!isoOrText) return null;
  const t = String(isoOrText).trim();
  if (!t || t === "—" || t.toLowerCase() === "null") return null;

  if (t.toLowerCase().includes("pending")) {
    return "Time pending";
  }

  // Check if it's already an ISO timestamp or date parseable
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
    const parsed = new Date(t);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(parsed);
    }
  }

  return t;
}

/** Uniform callback cell text for the dashboard table. */
export function formatCallbackCell(lead: Lead): { text: string; isPending: boolean; isScheduled: boolean } {
  if (lead.callback_scheduled_at) {
    const d = new Date(lead.callback_scheduled_at);
    if (!Number.isNaN(d.getTime())) {
      const formatted = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(d);
      return { text: formatted, isPending: false, isScheduled: true };
    }
  }

  const raw = lead.callback_time?.trim();
  if (!raw) {
    return { text: "—", isPending: false, isScheduled: false };
  }

  if (raw.toLowerCase().includes("pending")) {
    return { text: "Time pending", isPending: true, isScheduled: false };
  }

  const formatted = formatUniformDateTime(raw);
  return { text: formatted || raw, isPending: false, isScheduled: true };
}
