import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { SalespersonPerformanceReportPayload } from "@/lib/salesperson/performance-report-types";
import {
  BodyText,
  CoverLogo,
  GoldRule,
  InsightList,
  KpiCard,
  PageFooter,
  SectionTitle,
  SimpleTable,
} from "@/lib/reports/pdf/primitives";
import { styles, theme } from "@/lib/reports/pdf/theme";

type Props = { data: SalespersonPerformanceReportPayload; logoUrl: string };

function fmtShort(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function SalespersonPerformanceReportDocument({ data, logoUrl }: Props) {
  const s = data.summary;
  const kindLabel =
    data.reportKind === "daily" ? "Daily" : data.reportKind === "weekly" ? "Weekly" : data.reportKind === "monthly" ? "Monthly" : "";
  const reportTitle = kindLabel
    ? `Salesperson ${kindLabel} Performance Report`
    : "Salesperson Performance Report";

  return (
    <Document title={`${reportTitle} — ${data.salespersonName} — ${data.periodLabel}`}>
      <Page size="A4" style={styles.coverPage}>
        <View style={styles.coverHeader}>
          <CoverLogo logoUrl={logoUrl} />
          <Text style={styles.coverBrand}>IVVLIN · SALES TEAM</Text>
        </View>
        <View style={styles.coverBody}>
          <GoldRule />
          <Text style={styles.h1}>{reportTitle}</Text>
          <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 24 }}>
            Follow-up discipline · Missed deadlines · Lead-level detail
          </Text>
          <Text style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{data.salespersonName}</Text>
          <Text style={{ fontSize: 11, color: theme.muted, marginBottom: 4 }}>{data.salespersonEmail}</Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>{data.projectName}</Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>{data.periodLabel}</Text>
          <Text style={styles.muted}>Generated {data.generatedAt}</Text>
          <View style={{ marginTop: 32, paddingTop: 16, borderTopWidth: 1, borderColor: theme.border }}>
            <BodyText>
              Separate from Vaani automated nurture — this report measures salesperson personal follow-up tasks only.
            </BodyText>
          </View>
        </View>
        <PageFooter />
      </Page>

      {data.empty ? (
        <Page size="A4" style={styles.page}>
          <SectionTitle>No data for this period</SectionTitle>
          <BodyText>
            No assigned leads or follow-ups for {data.salespersonName} in {data.periodLabel}.
          </BodyText>
          <PageFooter />
        </Page>
      ) : (
        <>
          <Page size="A4" style={styles.page}>
            <SectionTitle>Executive Summary</SectionTitle>
            <View style={styles.kpiGrid}>
              <KpiCard label="Assigned leads" value={s.assignedLeads} />
              <KpiCard label="Follow-ups total" value={s.followUpsTotal} />
              <KpiCard label="Completed" value={s.followUpsCompleted} />
              <KpiCard label="Overdue / missed" value={s.followUpsOverdue} />
              <KpiCard label="Missed deadlines" value={s.missedDeadlines} />
              <KpiCard label="Late completions" value={s.lateCompletions} />
              <KpiCard label="Completion rate" value={`${s.completionRatePct}%`} />
              <KpiCard label="Avg FU / lead" value={s.avgFollowUpsPerLead} />
              <KpiCard label="Reschedules" value={s.rescheduleEvents} />
              <KpiCard label="Site visits booked" value={s.siteVisitsBooked} />
              <KpiCard label="Visits completed" value={s.siteVisitsCompleted} />
              <KpiCard label="SLA breached" value={s.slaBreachedLeads} />
            </View>

            <SectionTitle>Key insights</SectionTitle>
            <InsightList items={data.insights} />

            <SectionTitle>Recommendations</SectionTitle>
            <InsightList items={data.recommendations} />
            <PageFooter />
          </Page>

          <Page size="A4" style={styles.page}>
            <SectionTitle>Follow-up pipeline</SectionTitle>
            <SimpleTable
              headers={["Status", "Count"]}
              flex={[2, 1]}
              rows={[
                ["Completed", s.followUpsCompleted],
                ["Overdue (missed open)", s.followUpsOverdue],
                ["Due now", s.followUpsDue],
                ["Upcoming / scheduled", s.followUpsScheduled],
                ["Cancelled", s.followUpsCancelled],
                ["Late completions", s.lateCompletions],
                ["Reschedule events", s.rescheduleEvents],
              ]}
            />

            <SectionTitle>Site visits & engagement</SectionTitle>
            <SimpleTable
              headers={["Metric", "Count"]}
              flex={[2, 1]}
              rows={[
                ["Site visits booked", s.siteVisitsBooked],
                ["Site visits completed", s.siteVisitsCompleted],
                ["No-shows", s.siteVisitsNoShow],
                ["Re-engaged leads", s.reengagedLeads],
                ["SLA breached (no first touch)", s.slaBreachedLeads],
              ]}
            />
            <PageFooter />
          </Page>

          <Page size="A4" style={styles.page}>
            <SectionTitle>Missed deadlines by lead</SectionTitle>
            <BodyText>
              Leads where a follow-up was overdue or completed after the scheduled time. Review these first.
            </BodyText>
            {data.missedLeadRows.length === 0 ? (
              <BodyText>No missed deadlines in this period.</BodyText>
            ) : (
              <SimpleTable
                headers={["Lead", "Missed", "Overdue", "Late", "FUs", "Status"]}
                flex={[2.2, 0.7, 0.7, 0.7, 0.6, 1.2]}
                rows={data.missedLeadRows.slice(0, 18).map((r) => [
                  r.leadName,
                  r.missedDeadlines,
                  r.followUpsOverdue,
                  r.lateCompletions,
                  r.followUpsTotal,
                  r.status,
                ])}
              />
            )}

            {data.missedLeadRows.slice(0, 8).map((r) =>
              r.missedAtLabels.length > 0 ? (
                <View key={r.leadId} style={{ marginBottom: 8 }} wrap={false}>
                  <Text style={{ fontSize: 10, fontWeight: 700, marginBottom: 2 }}>{r.leadName}</Text>
                  {r.missedAtLabels.slice(0, 4).map((line, i) => (
                    <Text key={i} style={{ fontSize: 8, color: theme.muted, marginBottom: 2 }}>
                      • {line}
                    </Text>
                  ))}
                </View>
              ) : null,
            )}
            <PageFooter />
          </Page>

          <Page size="A4" style={styles.page}>
            <SectionTitle>All assigned leads — follow-up detail</SectionTitle>
            <SimpleTable
              headers={["Lead", "FUs", "Done", "Missed", "Avg*", "Visit", "Next FU"]}
              flex={[2, 0.55, 0.55, 0.65, 0.55, 0.7, 1.2]}
              rows={data.leadRows.slice(0, 22).map((r) => [
                r.leadName,
                r.followUpsTotal,
                r.followUpsCompleted,
                r.missedDeadlines,
                r.followUpsTotal,
                r.siteVisitStatus || "—",
                fmtShort(r.nextFollowUpAt),
              ])}
            />
            <Text style={{ fontSize: 8, color: theme.subtle, marginTop: 6 }}>
              * Avg FU / lead (portfolio) = {s.avgFollowUpsPerLead}. Per-row “FUs” is follow-ups for that lead in this report window.
            </Text>
            <PageFooter />
          </Page>

          {data.leadRows.length > 22 ? (
            <Page size="A4" style={styles.page}>
              <SectionTitle>All assigned leads — continued</SectionTitle>
              <SimpleTable
                headers={["Lead", "Phone", "Interest", "Engagement", "Stage", "Last contact"]}
                flex={[1.6, 1.2, 0.7, 1, 1.1, 1.1]}
                rows={data.leadRows.slice(22, 50).map((r) => [
                  r.leadName,
                  r.phone,
                  r.interest,
                  r.engagement,
                  r.stage,
                  fmtShort(r.lastContactAt),
                ])}
              />
              <PageFooter />
            </Page>
          ) : null}
        </>
      )}
    </Document>
  );
}
