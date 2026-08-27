"use client";

import LeadsClient from "@/components/dashboard/leads/LeadsClient";
import LeadFormHost from "@/components/dashboard/leads/LeadFormHost";
import type { LeadFormProjectOption } from "@/lib/leads/lead-form-options";
import type { Lead } from "@/lib/types";
import type { LeadsFilterParam } from "@/lib/dashboard/pipeline-buckets";
import type { CrmDataMode } from "@/lib/dashboard/crm-data-mode";

type VisitInfo = { scheduled_at: string; status: string | null };

type Props = {
  clientId: string;
  leads: Lead[];
  siteVisitLeadIds: string[];
  visitByLeadId: Record<string, VisitInfo>;
  projectSalespersonByName: Record<string, string>;
  projects: LeadFormProjectOption[];
  initialBucket: LeadsFilterParam;
  counts: {
    all: number;
    hot: number;
    warm: number;
    cold: number;
    site_visit: number;
    lost: number;
    new?: number;
    qualified?: number;
    closed?: number;
    reengaged?: number;
  };
  showAssignedTo?: boolean;
  dataMode?: CrmDataMode;
};

/** Form host is a sibling of the table — typing never re-renders 2000+ lead rows. */
export default function LeadsPageClient(props: Props) {
  return (
    <>
      {props.dataMode !== "demo" ? <LeadFormHost projects={props.projects} showAddButton={false} /> : null}
      <LeadsClient
        clientId={props.clientId}
        leads={props.leads}
        siteVisitLeadIds={props.siteVisitLeadIds}
        visitByLeadId={props.visitByLeadId}
        projectSalespersonByName={props.projectSalespersonByName}
        initialBucket={props.initialBucket}
        counts={props.counts}
        showAssignedTo={props.showAssignedTo}
        dataMode={props.dataMode}
      />
    </>
  );
}
