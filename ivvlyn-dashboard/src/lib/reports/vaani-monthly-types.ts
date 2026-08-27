export type VaaniSourceLabel =
  | "Meta Ads"
  | "CTWA"
  | "WhatsApp"
  | "Website"
  | "Manual upload"
  | "Referral"
  | "Google Ads"
  | "Other";

export type SourceRow = {
  source: VaaniSourceLabel;
  leads: number;
  engaged: number;
  qualified: number;
  siteVisits: number;
  conversionPct: number;
};

export type ProjectRow = {
  project: string;
  leads: number;
  hot: number;
  warm: number;
  cold: number;
  engaged: number;
  qualified: number;
  siteVisits: number;
  conversionPct: number;
};

export type VaaniMonthlyReportPayload = {
  clientName: string;
  planName: string;
  periodType: "monthly" | "weekly" | "daily";
  monthKey: string;
  monthLabel: string;
  generatedAt: string;
  empty: boolean;

  summary: {
    totalLeads: number;
    hot: number;
    warm: number;
    cold: number;
    newLeads: number;
    engaged: number;
    reengaged: number;
    qualified: number;
    siteVisits: number;
    conversionPct: number;
    engagementPct: number;
    qualificationPct: number;
    creditsLimit: number;
    creditsUsed: number;
    creditsLeft: number;
    overbilled: number;
  };

  temperature: { hot: number; warm: number; cold: number; newLeads: number };
  sources: SourceRow[];
  bestSource: VaaniSourceLabel | null;
  weakestSource: VaaniSourceLabel | null;
  projects: ProjectRow[];
  topProject: string | null;
  leastProject: string | null;

  officeHourLeads: number;
  afterOfficeHourLeads: number;
  afterOfficeHourPct: number;
  hourDistribution: { hour: number; label: string; count: number }[];
  bestHour: string;
  timeOfDay: { morning: number; afternoon: number; evening: number; night: number };

  dailyTrend: { date: string; label: string; count: number }[];
  peakDay: string | null;
  lowDay: string | null;

  followUp: {
    automatedReplies: number;
    followUpsSent: number;
    leadsReplied: number;
    replyRatePct: number;
    avgFirstResponseMin: number | null;
    dataAvailable: boolean;
  };

  /** Explicit client KPI: site-visit conversion achieved this period. */
  conversion: {
    rateAchievedPct: number;
    engagedToVisitPct: number;
    qualifiedToVisitPct: number;
    siteVisits: number;
    totalLeads: number;
    engaged: number;
    qualified: number;
  };

  /** Quality of customer replies received during Vaani follow-ups. */
  responseQuality: {
    followedUpLeads: number;
    repliedToFollowUp: number;
    highQuality: number;
    mediumQuality: number;
    lowQuality: number;
    qualityScorePct: number;
    dataAvailable: boolean;
  };

  handover: {
    assignedToSales: number;
    hotPending: number;
    qualifiedNotContacted: number;
    /** All site visits booked in the period (incl. completed). */
    siteVisitBooked: number;
  };

  insights: string[];
  recommendations: string[];
};
