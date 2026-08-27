import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { VaaniDailyReportPayload } from "@/lib/salesperson/aggregate-vaani-daily";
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

type Props = { data: VaaniDailyReportPayload; logoUrl: string };

export function VaaniDailyReportDocument({ data, logoUrl }: Props) {
  const s = data.summary;
  return (
    <Document title={`Vaani Daily Report — ${data.projectName} — ${data.dayLabel}`}>
      <Page size="A4" style={styles.coverPage}>
        <View style={styles.coverHeader}>
          <CoverLogo logoUrl={logoUrl} />
          <Text style={styles.coverBrand}>IVVLIN · VAANI</Text>
        </View>
        <View style={styles.coverBody}>
          <GoldRule />
          <Text style={styles.h1}>Vaani Daily Report</Text>
          <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 24 }}>
            AI sales activity for your assigned leads — today
          </Text>
          <Text style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{data.projectName}</Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>
            Prepared for {data.salespersonName}
          </Text>
          <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>{data.dayLabel}</Text>
          <Text style={styles.muted}>Generated {data.generatedAt}</Text>
        </View>
        <PageFooter />
      </Page>

      {data.empty ? (
        <Page size="A4" style={styles.page}>
          <SectionTitle>No data</SectionTitle>
          <BodyText>No assigned leads to summarize for today.</BodyText>
          <PageFooter />
        </Page>
      ) : (
        <>
          <Page size="A4" style={styles.page}>
            <SectionTitle>Today at a glance</SectionTitle>
            <View style={styles.kpiGrid}>
              <KpiCard label="Assigned leads" value={s.assignedLeads} />
              <KpiCard label="Active / engaged" value={s.activeEngaged} />
              <KpiCard label="Re-engaged today" value={s.reengagedToday} />
              <KpiCard label="Hot" value={s.hotLeads} />
              <KpiCard label="Warm" value={s.warmLeads} />
              <KpiCard label="No reply" value={s.noReply} />
              <KpiCard label="Site visits on book" value={s.siteVisitsScheduled} />
              <KpiCard label="Chat signals" value={s.messagesPreviewed} />
            </View>
            <SectionTitle>Insights</SectionTitle>
            <InsightList items={data.insights} />
            <PageFooter />
          </Page>

          <Page size="A4" style={styles.page}>
            <SectionTitle>Re-engagements today</SectionTitle>
            {data.reengagementRows.length === 0 ? (
              <BodyText>No new Vaani re-engagements today yet.</BodyText>
            ) : (
              <SimpleTable
                headers={["Lead", "Time", "Preview"]}
                flex={[1.4, 0.7, 2.4]}
                rows={data.reengagementRows.map((r) => [r.leadName, r.at, r.preview.slice(0, 80)])}
              />
            )}

            <SectionTitle>Assigned leads — Vaani context</SectionTitle>
            <SimpleTable
              headers={["Lead", "Interest", "Engagement", "Re-eng.", "Summary"]}
              flex={[1.3, 0.6, 0.9, 0.55, 2]}
              rows={data.leadRows.slice(0, 20).map((r) => [
                r.leadName,
                r.interest,
                r.engagement,
                r.reengagedToday ? "Yes" : "—",
                r.summary.slice(0, 60),
              ])}
            />
            <PageFooter />
          </Page>
        </>
      )}
    </Document>
  );
}
