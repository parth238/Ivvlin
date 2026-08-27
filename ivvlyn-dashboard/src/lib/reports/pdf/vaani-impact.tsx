import { Text, View } from "@react-pdf/renderer";
import type { VaaniMonthlyReportPayload } from "@/lib/reports/vaani-monthly-types";
import { theme } from "@/lib/reports/pdf/theme";

export type ImpactSegment = {
  text: string;
  bold?: boolean;
  redBold?: boolean;
};

export type VaaniImpactPoint = {
  headline: string;
  paragraphs: ImpactSegment[][];
};

function fmt(n: number): string {
  return new Intl.NumberFormat("en-US").format(Math.max(0, Math.round(n)));
}

function pctLabel(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** Build the 11 “Vaani Impact” points from live report metrics. */
export function buildVaaniImpactPoints(data: VaaniMonthlyReportPayload): VaaniImpactPoint[] {
  const s = data.summary;
  const f = data.followUp;
  const total = s.totalLeads;
  const after = data.afterOfficeHourLeads;
  const afterPct = data.afterOfficeHourPct;
  const engaged = s.engaged;
  const engagementPct = s.engagementPct;
  const hot = s.hot;
  const warm = s.warm;
  const cold = s.cold;
  const qualified = s.qualified;
  const qualificationPct = s.qualificationPct;
  const visits = s.siteVisits;
  const outbound = f.followUpsSent;
  const autoReplies = f.automatedReplies;
  const replied = f.leadsReplied;
  const peakHour = data.bestHour || "—";
  const topProject = data.topProject || "the top project";
  const bestSource = data.bestSource || "the top source";
  const limit = s.creditsLimit;
  const over = s.overbilled;

  return [
    {
      headline: `“${pctLabel(afterPct)}% of your opportunities came when the office was closed.”`,
      paragraphs: [
        [
          { text: `${fmt(after)} out of ${fmt(total)} leads arrived outside 10 AM–7 PM.`, bold: true },
          {
            text: " Without a 24×7 response layer, more than half of the month’s opportunities depended on someone being available after working hours. ",
          },
          { text: "Vaani was already there.", bold: true },
        ],
      ],
    },
    {
      headline: `“Your customer’s peak buying hour was ${peakHour} — not 10 AM.”`,
      paragraphs: [
        [
          {
            text: `The highest lead activity happened around ${peakHour}, when a conventional sales office is already closed. Customer interest doesn’t follow office timings.`,
          },
        ],
        [{ text: "Vaani does.", bold: true }],
      ],
    },
    {
      headline: "“You paid Meta for the lead. Vaani made sure the opportunity wasn’t ignored.”",
      paragraphs: [
        [
          {
            text: "Every paid lead represents marketing spend. If that lead waits hours for attention, the business risks wasting the opportunity it already paid to generate.",
          },
        ],
        [
          { text: "Vaani created an " },
          { text: "always-on first-response and follow-up layer", bold: true },
          {
            text: ", allowing paid leads to enter the sales process immediately instead of simply sitting inside a CRM.",
          },
        ],
        [
          {
            text: "Marketing brought the lead. Vaani made sure the opportunity was worked.",
            redBold: true,
          },
        ],
      ],
    },
    {
      headline: `“${fmt(total)} enquiries did not become ${fmt(total)} tasks for your sales team.”`,
      paragraphs: [
        [
          { text: "Vaani automatically separated the database into " },
          { text: `${fmt(hot)} Hot, ${fmt(warm)} Warm and ${fmt(cold)} Cold leads`, bold: true },
          { text: ", surfacing " },
          { text: `${fmt(qualified)} qualified Hot + Warm opportunities`, bold: true },
          { text: " from thousands of enquiries." },
        ],
        [
          {
            text: `Instead of asking salespeople to manually discover intent across ${fmt(total)}+ conversations:`,
          },
        ],
        [
          {
            text: "Your salespeople don’t need to find the opportunity. Vaani brings the opportunity to them.",
            redBold: true,
          },
        ],
      ],
    },
    {
      headline: "“Vaani didn’t just send messages — it conducted thousands of sales interactions.”",
      paragraphs: [
        [
          { text: "During this period, Vaani handled " },
          { text: `${fmt(outbound)} outbound messages and ${fmt(autoReplies)} automated replies`, bold: true },
          { text: ", while " },
          { text: `${fmt(replied)} leads replied.`, bold: true },
        ],
        [
          {
            text: "That is thousands of repetitive interactions that otherwise require continuous human time and attention.",
          },
        ],
        [
          {
            text: "Automation didn’t replace your sales team. It removed thousands of repetitive conversations from their workload.",
            redBold: true,
          },
        ],
      ],
    },
    {
      headline: `“${pctLabel(engagementPct)}% of leads engaged — Vaani turned an ad database into conversations.”`,
      paragraphs: [
        [
          { text: `${fmt(engaged)} of ${fmt(total)} leads engaged`, bold: true },
          { text: ", producing a " },
          { text: `${pctLabel(engagementPct)}% engagement rate.`, bold: true },
        ],
        [{ text: "Generating a lead is marketing." }],
        [
          {
            text: "Getting that person into a conversation, understanding what they want and moving them toward the right project is where ",
          },
          { text: "Vaani starts extracting value from that lead.", bold: true },
        ],
      ],
    },
    {
      headline: `“Vaani found ${fmt(qualified)} real opportunities hidden inside ${fmt(total)} enquiries.”`,
      paragraphs: [
        [
          { text: "Vaani identified " },
          { text: `${fmt(qualified)} Hot + Warm leads`, bold: true },
          { text: ", representing a " },
          { text: `${pctLabel(qualificationPct)}% qualification rate.`, bold: true },
        ],
        [
          { text: "The business no longer has just a database of phone numbers. It has an " },
          { text: "intent-based sales pipeline.", bold: true },
        ],
        [
          {
            text: `${fmt(total)} Raw Leads → ${fmt(engaged)} Conversations → ${fmt(qualified)} Qualified Opportunities → ${fmt(visits)} Site Visits`,
            redBold: true,
          },
        ],
      ],
    },
    {
      headline: "“Your sales team doesn’t need to chase 1,000 leads. They need to close the right 10.”",
      paragraphs: [
        [{ text: "This is one of the biggest changes Vaani brings." }],
        [
          {
            text: "A salesperson’s most valuable resource is ",
          },
          { text: "not the number of leads available — it is their time", bold: true },
          {
            text: ". Instead of spending that time calling hundreds of low-intent or unresponsive prospects, Vaani works across the entire incoming database and identifies where genuine buying intent exists.",
          },
        ],
        [{ text: "The goal is simple:" }],
        [
          {
            text: "Let Vaani work the 1,000. Let your sales team focus on the 10 that can actually buy.",
            bold: true,
          },
        ],
        [
          { text: "Even within this reporting period, Vaani surfaced " },
          { text: `${fmt(hot)} Hot leads and ${fmt(warm)} Warm leads`, bold: true },
          { text: " from the overall pool." },
        ],
        [
          {
            text: "Vaani handles the volume. Your salespeople handle the value.",
            redBold: true,
          },
        ],
      ],
    },
    {
      headline:
        "“Closing property is a salesperson’s job. Making sure no potential buyer disappears before reaching the salesperson is Vaani’s job.”",
      paragraphs: [
        [
          { text: "Vaani’s responsibility is to " },
          {
            text: "respond, engage, understand intent, qualify, nurture and create the handover.",
            bold: true,
          },
        ],
        [
          {
            text: "The salesperson’s responsibility begins where human persuasion becomes most valuable: ",
          },
          {
            text: "site visits, relationship building, negotiation and closing.",
            bold: true,
          },
        ],
        [
          { text: "The system generated " },
          { text: `${fmt(visits)} site visits`, bold: true },
          { text: " during the reporting period." },
        ],
        [
          {
            text: "Vaani doesn’t replace your closers. Vaani makes sure your closers spend more time with people worth closing.",
            redBold: true,
          },
        ],
      ],
    },
    {
      headline: "“Vaani gave management intelligence that was previously buried inside conversations.”",
      paragraphs: [
        [{ text: "The report now tells management:" }],
        [{ text: `• ${topProject} generated the highest demand.` }],
        [{ text: `• ${bestSource} generated the highest lead volume.` }],
        [{ text: `• ${peakHour} was the peak lead hour.` }],
        [
          {
            text: "• Different projects showed dramatically different qualification and conversion behaviour.",
          },
        ],
        [{ text: "This means Vaani isn’t only handling conversations." }],
        [
          {
            text: "It is converting thousands of customer interactions into business intelligence that management can act on.",
            bold: true,
          },
        ],
      ],
    },
    {
      headline: `“The biggest result isn’t ${fmt(visits)} site visits. It’s that ${fmt(total)} opportunities received a system instead of depending on chance.”`,
      paragraphs: [
        [
          {
            text: `The allocated capacity was ${fmt(limit)} leads, yet actual volume reached ${fmt(total)} leads${
              over > 0 ? ` — ${fmt(over)} beyond the allocation` : ""
            }.`,
          },
        ],
        [
          {
            text: "Whether a lead came at 10 AM or 10 PM, whether the business received 20 leads or 146 leads in a day, Vaani’s process remained the same:",
          },
        ],
        [{ text: "Respond → Engage → Understand → Qualify → Nurture → Handover", bold: true }],
        [
          {
            text: "Opportunity no longer depends on whether someone happens to be available.",
            redBold: true,
          },
        ],
      ],
    },
  ];
}

export function ImpactRichText({ segments }: { segments: ImpactSegment[] }) {
  return (
    <Text style={{ fontSize: 9, color: theme.muted, lineHeight: 1.5, marginBottom: 4 }}>
      {segments.map((seg, i) => (
        <Text
          key={i}
          style={{
            fontFamily: seg.bold || seg.redBold ? "Helvetica-Bold" : "Helvetica",
            color: seg.redBold ? "#B91C1C" : theme.muted,
          }}
        >
          {seg.text}
        </Text>
      ))}
    </Text>
  );
}

export function ImpactPointBlock({
  index,
  point,
}: {
  index: number;
  point: VaaniImpactPoint;
}) {
  return (
    <View style={{ marginBottom: 12 }} wrap={false}>
      <Text
        style={{
          fontSize: 10,
          fontFamily: "Helvetica-Bold",
          color: theme.text,
          marginBottom: 4,
          lineHeight: 1.35,
        }}
      >
        {index}. {point.headline}
      </Text>
      {point.paragraphs.map((para, i) => (
        <ImpactRichText key={i} segments={para} />
      ))}
    </View>
  );
}

