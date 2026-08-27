import type {
  FollowUpItem,
  SalesLead,
  SalesNotification,
  SiteVisitItem,
} from "@/lib/salesperson/types";

export const SALESPERSON_EMAIL = "priyanka@sarthaksingapore.com";
export const SALESPERSON_NAME = "Priyanka";
export const SALESPERSON_PROJECT = "Singapore One Street";

function makeClock(now: Date) {
  const iso = (d: Date) => d.toISOString();
  const addMin = (m: number) => new Date(now.getTime() + m * 60 * 1000);
  const addHr = (h: number) => addMin(h * 60);
  const addDay = (d: number) => addHr(d * 24);
  return { now, iso, addMin, addHr, addDay };
}

function baseLead(
  idx: number,
  patch: Partial<SalesLead>,
  clock: ReturnType<typeof makeClock>,
): SalesLead {
  const { iso, addMin, addHr } = clock;
  return {
    id: `sp-lead-${idx}`,
    leadId: `L-SP-${1000 + idx}`,
    name: `Lead ${idx}`,
    phone: `+91 98${(10000000 + idx).toString().slice(0, 8)}`,
    email: `lead${idx}@example.com`,
    project: SALESPERSON_PROJECT,
    assignedTo: SALESPERSON_NAME,
    stage: "new",
    qualification: "Qualification Pending",
    status: "New",
    interest: "Unknown",
    engagement: "No Reply",
    channel: "WhatsApp",
    source: "Meta CTWA",
    lastContactAt: null,
    nextFollowUpAt: null,
    siteVisitAt: null,
    siteVisitStatus: null,
    budget: null,
    propertyPreference: null,
    purpose: null,
    purchaseTimeline: null,
    preferredLocation: null,
    financingRequired: "Unknown",
    probability: 20,
    firstResponseDueAt: iso(addMin(12 - idx)),
    createdAt: iso(addHr(-idx)),
    conversationSummary: "Initial enquiry received via WhatsApp.",
    conversationInsight: "First response pending.",
    transcriptSnippet: "Customer: Hi, details chahiye.",
    language: "Hinglish",
    attemptCount: 0,
    notes: [],
    timeline: [
      {
        id: `t-${idx}-1`,
        at: iso(addHr(-idx)),
        title: "Lead created",
        by: "System",
      },
      {
        id: `t-${idx}-2`,
        at: iso(addHr(-idx + 0.1)),
        title: `Lead assigned to ${SALESPERSON_NAME}`,
        by: "System",
      },
      {
        id: `t-${idx}-3`,
        at: iso(addHr(-idx + 0.2)),
        title: "SLA timer started",
        by: "System",
      },
    ],
    ...patch,
  };
}

/** Build mock leads relative to `now`. Call only on the client to avoid SSR/client time mismatches. */
export function buildMockSalesLeads(now: Date = new Date()): SalesLead[] {
  const clock = makeClock(now);
  const { iso, addMin, addHr, addDay } = clock;
  return [
    baseLead(1, {
      name: "Rhea Kulkarni",
      phone: "+91 98765 21001",
      email: "rhea.kulkarni@gmail.com",
      stage: "qualified",
      qualification: "Qualified",
      status: "Action Required",
      interest: "Hot",
      engagement: "Highly Active",
      source: "Meta Lead Form",
      budget: "₹1.45 crore",
      propertyPreference: "3 BHK",
      purpose: "Self-use",
      purchaseTimeline: "Within 2 months",
      preferredLocation: "Hinjewadi Phase 2",
      financingRequired: "No",
      probability: 82,
      lastContactAt: iso(addHr(-1)),
      nextFollowUpAt: iso(addHr(5)),
      conversationSummary: "Customer wants 3 BHK for self-use near Hinjewadi and asked for price breakup.",
      conversationInsight: "Strong intent. Push site visit and inventory shortlist today.",
      transcriptSnippet:
        "Customer: 3 BHK options and price details bhejo. Weekend visit possible.",
    }, clock),
    baseLead(2, {
      name: "Manish Batra",
      phone: "+91 98765 21002",
      email: "manishbatra@outlook.com",
      stage: "follow_up",
      qualification: "Partially Qualified",
      status: "Follow-up Due",
      interest: "Warm",
      engagement: "Active",
      source: "Website",
      budget: null,
      propertyPreference: "2 BHK",
      purpose: "Self-use",
      purchaseTimeline: "Unknown",
      preferredLocation: "Wakad",
      financingRequired: "Yes",
      probability: 54,
      lastContactAt: iso(addHr(-18)),
      nextFollowUpAt: iso(addHr(2)),
      conversationSummary: "Interested in 2 BHK and location fit, but budget not shared yet.",
      conversationInsight: "Budget and loan preference need confirmation before proposal.",
      transcriptSnippet: "Customer: 2 BHK availability? Budget later confirm karunga.",
    }, clock),
    baseLead(3, {
      name: "Aarti Nair",
      phone: "+91 98765 21003",
      email: "aartinair@gmail.com",
      stage: "new",
      qualification: "Qualification Pending",
      status: "Waiting for Customer",
      interest: "Cold",
      engagement: "No Reply",
      source: "Meta CTWA",
      probability: 14,
      firstResponseDueAt: iso(addMin(7)),
      conversationSummary:
        "Lead initiated contact through a standard WhatsApp ad message. Basic project information was shared, but no further response was received.",
      conversationInsight:
        "Lead has not engaged beyond initial enquiry. Re-establish contact and qualify requirement.",
      transcriptSnippet: "Customer: Hi. Vaani: Thank you for your interest in Singapore One Street.",
    }, clock),
    baseLead(4, {
      name: "Nitin Shah",
      phone: "+91 98765 21004",
      email: "nitin.shah@yahoo.com",
      stage: "follow_up",
      qualification: "Qualification Pending",
      status: "Action Required",
      interest: "Cold",
      engagement: "Slow Response",
      source: "Referral",
      attemptCount: 2,
      probability: 28,
      lastContactAt: iso(addHr(-3)),
      nextFollowUpAt: iso(addHr(4)),
      conversationSummary: "Two contact attempts made. Customer not answered yet.",
      conversationInsight: "Try evening retry and mark channel preference.",
      transcriptSnippet: "No inbound response yet.",
    }, clock),
    baseLead(5, {
      name: "Sonia Arora",
      phone: "+91 98765 21005",
      email: "sonia.arora@gmail.com",
      stage: "follow_up",
      qualification: "Partially Qualified",
      status: "Follow-up Due",
      interest: "Warm",
      engagement: "Active",
      source: "Meta Lead Form",
      probability: 60,
      lastContactAt: iso(addHr(-6)),
      nextFollowUpAt: iso(addHr(1)),
      conversationSummary: "Customer requested callback after 7 PM and asked for payment plan.",
      conversationInsight: "Callback window is crucial; discuss payment options and budget.",
      transcriptSnippet: "Customer: 7 baje call karein. EMI options chahiye.",
    }, clock),
    baseLead(6, {
      name: "Rahul Mehta",
      phone: "+91 98765 21006",
      email: "rahul.mehta@icloud.com",
      stage: "new",
      qualification: "Qualification Pending",
      status: "SLA Breached",
      interest: "Unknown",
      engagement: "Inactive",
      source: "Meta CTWA",
      probability: 18,
      firstResponseDueAt: iso(addMin(-18)),
      conversationSummary: "No valid contact outcome recorded before SLA deadline.",
      conversationInsight: "Immediate outreach and outcome logging required.",
      transcriptSnippet: "Initial outreach only.",
    }, clock),
    baseLead(7, {
      name: "Kavya Suri",
      phone: "+91 98765 21007",
      email: "kavya.suri@gmail.com",
      stage: "site_visit_scheduled",
      qualification: "Qualified",
      status: "Site Visit Scheduled",
      interest: "Hot",
      engagement: "Highly Active",
      source: "Website",
      budget: "₹1.65 crore",
      propertyPreference: "4 BHK",
      purpose: "Self-use",
      purchaseTimeline: "Within 1 month",
      preferredLocation: "Hinjewadi",
      financingRequired: "No",
      probability: 88,
      siteVisitAt: iso(addDay(1)),
      siteVisitStatus: "Confirmed",
      nextFollowUpAt: iso(addHr(20)),
      conversationSummary: "Visit confirmed for tomorrow with family.",
      conversationInsight: "Share unit shortlist before visit and confirm logistics.",
      transcriptSnippet: "Customer: Tomorrow 11 AM visit confirm.",
    }, clock),
    baseLead(8, {
      name: "Aniket Joshi",
      phone: "+91 98765 21008",
      email: "aniket.joshi@gmail.com",
      stage: "qualified",
      qualification: "Qualified",
      status: "Action Required",
      interest: "Hot",
      engagement: "Re-engaged",
      source: "WhatsApp",
      budget: "₹1.5 crore",
      propertyPreference: "4 BHK",
      purpose: "Self-use",
      purchaseTimeline: "Within 3 months",
      preferredLocation: "Wakad",
      financingRequired: "Yes",
      probability: 75,
      lastContactAt: iso(addHr(-4)),
      nextFollowUpAt: iso(addHr(8)),
      conversationSummary: "Requirement changed from 3 BHK to 4 BHK after latest call.",
      conversationInsight: "Update inventory and financing options for revised requirement.",
      transcriptSnippet: "Customer: 3 BHK nahi, 4 BHK dekhna hai.",
      timeline: [
        {
          id: "t-8-1",
          at: iso(addHr(-12)),
          title: "Property preference changed",
          by: "Salesperson",
          oldValue: "3 BHK",
          newValue: "4 BHK",
          sourceNote: "Updated by Priyanka from contact note",
        },
      ],
    }, clock),
    baseLead(9, {
      name: "Pooja Verma",
      phone: "+91 98765 21009",
      email: "pooja.verma@gmail.com",
      stage: "waiting_customer",
      qualification: "Partially Qualified",
      status: "Waiting for Customer",
      interest: "Warm",
      engagement: "Slow Response",
      source: "Instagram",
      budget: "₹1.2 crore",
      propertyPreference: "2.5 BHK",
      purpose: "Investment",
      purchaseTimeline: "Within 6 months",
      preferredLocation: "Baner",
      financingRequired: "Unknown",
      probability: 46,
      lastContactAt: iso(addHr(-10)),
      nextFollowUpAt: iso(addDay(1)),
      conversationSummary: "Customer asked for ROI numbers and is reviewing with spouse.",
      conversationInsight: "Share investment comparison and set next callback.",
      transcriptSnippet: "Customer: spouse discuss karke revert karti hun.",
    }, clock),
    baseLead(10, {
      name: "Tarun Kapoor",
      phone: "+91 98765 21010",
      email: "tarun.kapoor@gmail.com",
      stage: "lost",
      qualification: "Not Qualified",
      status: "Lost",
      interest: "Cold",
      engagement: "Inactive",
      source: "Meta CTWA",
      probability: 8,
      lastContactAt: iso(addDay(-2)),
      nextFollowUpAt: null,
      conversationSummary: "Customer marked not interested after discussing pricing.",
      conversationInsight: "Keep in low-frequency nurture list only.",
      transcriptSnippet: "Customer: Not interested currently.",
    }, clock),
    baseLead(11, {
      name: "Meera Joshi",
      phone: "+91 98765 21011",
      email: "meera.joshi@gmail.com",
      stage: "closed",
      qualification: "Qualified",
      status: "Closed",
      interest: "Hot",
      engagement: "Inactive",
      source: "Walk-in",
      budget: "₹2.1 crore",
      propertyPreference: "4 BHK · Plot sold",
      purpose: "End use",
      purchaseTimeline: "Booked",
      preferredLocation: "Baner",
      financingRequired: "Yes",
      probability: 100,
      lastContactAt: iso(addDay(-1)),
      nextFollowUpAt: null,
      siteVisitAt: iso(addDay(-5)),
      siteVisitStatus: "Completed",
      conversationSummary: "Deal closed — plot booked after site visit and negotiation.",
      conversationInsight: "Closed won. Keep in closed pipeline for reporting.",
      transcriptSnippet: "Customer: Booking confirm karte hain.",
      timeline: [
        {
          id: "t-11-1",
          at: iso(addDay(-1)),
          title: "Deal closed · plot sold",
          by: "Salesperson",
          newValue: "Closed",
          sourceNote: "Booking confirmed by Priyanka",
        },
      ],
    }, clock),
  ];
}

export function buildMockNotifications(leads: SalesLead[], now: Date = new Date()): SalesNotification[] {
  const { iso, addMin } = makeClock(now);
  return [
    {
      id: "n-1",
      at: iso(addMin(-5)),
      type: "sla_approaching",
      title: "SLA approaching",
      detail: `${leads[0]?.name} has less than 5 minutes for first response.`,
      leadId: leads[0]?.leadId ?? "",
      unread: true,
    },
    {
      id: "n-2",
      at: iso(addMin(-15)),
      type: "sla_breached",
      title: "SLA breached",
      detail: `${leads[5]?.name} exceeded first response deadline.`,
      leadId: leads[5]?.leadId ?? "",
      unread: true,
    },
    {
      id: "n-3",
      at: iso(addMin(-40)),
      type: "follow_up_due",
      title: "Follow-up due",
      detail: `${leads[4]?.name} callback due at 7 PM.`,
      leadId: leads[4]?.leadId ?? "",
      unread: false,
    },
  ];
}

export function deriveFollowUps(leads: SalesLead[]): FollowUpItem[] {
  return leads
    .filter((l) => Boolean(l.nextFollowUpAt))
    .map((l, idx) => {
      const due = new Date(l.nextFollowUpAt!);
      const nowTs = Date.now();
      let status: FollowUpItem["status"] = "Upcoming";
      if (due.getTime() < nowTs) status = "Overdue";
      else if (due.toDateString() === new Date(nowTs).toDateString()) status = "Due today";
      return {
        id: `fu-${idx}-${l.id}`,
        leadId: l.leadId,
        leadName: l.name,
        type: l.status === "Site Visit Scheduled" ? "Site Visit" : "Retry",
        dueAt: l.nextFollowUpAt!,
        reason: l.conversationInsight,
        status,
      };
    });
}

export function deriveSiteVisits(leads: SalesLead[]): SiteVisitItem[] {
  return leads
    .filter((l) => Boolean(l.siteVisitAt))
    .map((l, idx) => ({
      id: `sv-${idx}-${l.id}`,
      leadId: l.leadId,
      leadName: l.name,
      leadPhone: l.phone,
      project: l.project,
      visitAt: l.siteVisitAt!,
      visitors: 2,
      pickupRequired: false,
      customerNote: "Customer will reach directly at site office.",
      status: l.siteVisitStatus ?? "Proposed",
      outcome: null,
      nextAction: l.nextFollowUpAt ? "Follow-up after visit" : null,
      rescheduleCount: l.siteVisitRescheduleCount ?? 0,
      rescheduleHistory: l.siteVisitRescheduleHistory ?? [],
    }));
}

/** Detect site-visit intent in a free-text contact note and return a scheduled ISO time. */
export function detectSiteVisitFromNote(note: string): { at: string; matched: boolean } | null {
  const text = note.trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  const mentionsVisit =
    /site\s*visit/i.test(text) ||
    (/\b(visit|visiting)\b/i.test(text) &&
      /(schedule|book|confirm|tomorrow|today|kal|aaj|come|coming|office|project|site|on\s+\d)/i.test(text));

  if (!mentionsVisit) return null;

  const now = new Date();
  const parsed = parseNoteDateTime(text, now);
  return { at: parsed.toISOString(), matched: true };
}

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseNoteTime(text: string): { hour: number; minute: number } | null {
  const lower = text.toLowerCase();
  const ampm = lower.match(
    /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/i,
  );
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] ? Number(ampm[2]) : 0;
    const period = ampm[3].replace(/\./g, "").toLowerCase();
    if (period.startsWith("p") && hour < 12) hour += 12;
    if (period.startsWith("a") && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) return { hour, minute };
  }

  const hhmm = lower.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?::\d{2})?\b/);
  if (hhmm) {
    return { hour: Number(hhmm[1]), minute: Number(hhmm[2]) };
  }

  const oclock = lower.match(/\b(?:at\s+)?(\d{1,2})\s*o'?clock\b/);
  if (oclock) {
    let hour = Number(oclock[1]);
    if (hour >= 1 && hour <= 11) {
      // assume afternoon for site visits if no am/pm
      if (hour < 8) hour += 12;
    }
    if (hour >= 0 && hour <= 23) return { hour, minute: 0 };
  }

  return null;
}

function parseNoteDateTime(text: string, now: Date): Date {
  const lower = text.toLowerCase();
  const time = parseNoteTime(text) ?? { hour: 11, minute: 0 };

  const applyTime = (d: Date) => {
    const out = new Date(d);
    out.setHours(time.hour, time.minute, 0, 0);
    return out;
  };

  // Absolute: 29/7/2026, 29-07-2026, 29.7.26
  const dmy = lower.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return applyTime(new Date(year, month, day));
    }
  }

  // Absolute ISO-ish: 2026-07-29
  const ymd = lower.match(/\b(20\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return applyTime(new Date(year, month, day));
    }
  }

  // 30 July / 30th July 2026 / July 30 / July 30th, 2026
  const dayMonth = lower.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/,
  );
  if (dayMonth) {
    const day = Number(dayMonth[1]);
    const month = MONTHS[dayMonth[2]];
    const year = dayMonth[3] ? Number(dayMonth[3]) : now.getFullYear();
    if (month != null && day >= 1 && day <= 31) {
      let d = applyTime(new Date(year, month, day));
      if (!dayMonth[3] && d.getTime() < now.getTime() - 12 * 60 * 60 * 1000) {
        d = applyTime(new Date(year + 1, month, day));
      }
      return d;
    }
  }

  const monthDay = lower.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/,
  );
  if (monthDay) {
    const month = MONTHS[monthDay[1]];
    const day = Number(monthDay[2]);
    const year = monthDay[3] ? Number(monthDay[3]) : now.getFullYear();
    if (month != null && day >= 1 && day <= 31) {
      let d = applyTime(new Date(year, month, day));
      if (!monthDay[3] && d.getTime() < now.getTime() - 12 * 60 * 60 * 1000) {
        d = applyTime(new Date(year + 1, month, day));
      }
      return d;
    }
  }

  // on the 15th / on 15th
  const ordinal = lower.match(/\bon\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/);
  if (ordinal) {
    const day = Number(ordinal[1]);
    let year = now.getFullYear();
    let month = now.getMonth();
    if (day < now.getDate()) {
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }
    return applyTime(new Date(year, month, day));
  }

  let dayOffset: number | null = null;
  if (/\b(today|aaj)\b/i.test(lower)) dayOffset = 0;
  else if (/\b(day after tomorrow|parso)\b/i.test(lower)) dayOffset = 2;
  else if (/\b(tomorrow|kal)\b/i.test(lower)) dayOffset = 1;

  if (dayOffset != null) {
    const at = new Date(now);
    at.setDate(at.getDate() + dayOffset);
    return applyTime(at);
  }

  // Weekday: next Monday / Monday / this Saturday
  const weekdayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const weekdayMatch = lower.match(
    /\b(?:next\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)\b/,
  );
  if (weekdayMatch) {
    const raw = weekdayMatch[1];
    const key = weekdayNames.find((w) => w.startsWith(raw.slice(0, 3))) ?? null;
    if (key) {
      const target = weekdayNames.indexOf(key);
      const forceNext = /\bnext\s+(sun|mon|tue|wed|thu|fri|sat)/i.test(lower);
      let delta = (target - now.getDay() + 7) % 7;
      if (delta === 0 || forceNext) delta = delta === 0 ? 7 : delta;
      const at = new Date(now);
      at.setDate(at.getDate() + delta);
      return applyTime(at);
    }
  }

  // Default: tomorrow at parsed/default time
  const fallback = new Date(now);
  fallback.setDate(fallback.getDate() + 1);
  return applyTime(fallback);
}

export function buildSalespersonBriefingItems(input: {
  leads: SalesLead[];
  siteVisits: SiteVisitItem[];
  followUps: FollowUpItem[];
}): Array<{
  icon: "Moon" | "Calendar" | "RefreshCw" | "PhoneCall" | "Bot";
  text: string;
  details: string[];
  href?: string;
}> {
  const { leads, siteVisits, followUps } = input;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const newToday = leads.filter((l) => {
    const t = new Date(l.createdAt).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  const visitsToday = siteVisits.filter((v) => {
    const t = new Date(v.visitAt).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  const actionRequired = leads.filter((l) => l.status === "Action Required" || l.status === "SLA Breached");
  const dueFollowUps = followUps.filter((f) => f.status === "Due today" || f.status === "Overdue");

  return [
    {
      icon: "Moon",
      text: `${newToday.length} new lead${newToday.length === 1 ? "" : "s"} assigned today`,
      details:
        newToday.length > 0
          ? newToday.slice(0, 8).map((l) => `${l.name} · ${l.phone}`)
          : ["No new leads assigned today."],
      href: "/salesperson",
    },
    {
      icon: "Calendar",
      text: `${visitsToday.length} site visit${visitsToday.length === 1 ? "" : "s"} scheduled today`,
      details:
        visitsToday.length > 0
          ? visitsToday.slice(0, 8).map(
              (v) =>
                `${new Date(v.visitAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} — ${v.leadName}`,
            )
          : ["No site visits on today's calendar."],
      href: "/salesperson/site-visits",
    },
    {
      icon: "PhoneCall",
      text: `${dueFollowUps.length} follow-up${dueFollowUps.length === 1 ? "" : "s"} need attention`,
      details:
        dueFollowUps.length > 0
          ? dueFollowUps.slice(0, 8).map((f) => `${f.leadName} · ${f.type} · ${f.status}`)
          : ["No follow-ups overdue or due today."],
      href: "/salesperson/follow-ups",
    },
    {
      icon: "RefreshCw",
      text: `${actionRequired.length} lead${actionRequired.length === 1 ? "" : "s"} need action`,
      details:
        actionRequired.length > 0
          ? actionRequired.slice(0, 8).map((l) => `${l.name} · ${l.status}`)
          : ["All assigned leads are currently on track."],
      href: "/salesperson",
    },
  ];
}

