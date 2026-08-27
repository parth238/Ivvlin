import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { createAdminDataClient, fetchAdminClientById } from "@/lib/admin/clients-query";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { ThreadMessage } from "@/components/dashboard/ConversationThread";
import type { TeamMember } from "@/components/dashboard/conversations/InboxTeamPanel";
import ConversationsClient from "@/components/dashboard/conversations/ConversationsClient";
import { parseInboxFilter } from "@/lib/conversations/inbox-filter";
import { fetchInboxList } from "@/lib/conversations/load-inbox-list";
import { loadMergedThreadForLead, loadVoiceDemoThread } from "@/lib/conversations/load-thread";

export default async function AdminTenantConversationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ clientId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const { clientId } = await params;
  const supabase = await createAdminDataClient();
  if (!supabase) notFound();

  const client = await fetchAdminClientById(supabase, clientId);
  if (!client) notFound();

  const resolved = searchParams ? await searchParams : undefined;
  const leadIdParam = resolved?.leadId;
  const activeLeadId = typeof leadIdParam === "string" ? leadIdParam : null;
  const filterRaw = resolved?.filter;
  const filterStr = typeof filterRaw === "string" ? filterRaw : "all";
  const inboxFilter = parseInboxFilter(filterStr);

  const svc = createServiceRoleClient() ?? supabase;
  const { team, items, resolvedActiveLeadId } = await fetchInboxList(svc, clientId, activeLeadId);

  let threadMessages: ThreadMessage[] = [];
  if (resolvedActiveLeadId) {
    const activeItem = items.find((i) => i.lead_id === resolvedActiveLeadId);
    try {
      threadMessages = activeItem?.voice_session_id
        ? ((await loadVoiceDemoThread(svc, svc, clientId, activeItem.voice_session_id)) as ThreadMessage[])
        : ((await loadMergedThreadForLead(
            svc,
            svc,
            clientId,
            resolvedActiveLeadId,
            activeItem?.lead_uuid ?? null,
          )) as ThreadMessage[]);
    } catch {
      threadMessages = [];
    }
  }

  return (
    <ConversationsClient
      clientId={clientId}
      items={items}
      activeLeadId={resolvedActiveLeadId}
      threadMessages={threadMessages}
      team={team as TeamMember[]}
      currentUserId={admin.userId}
      inboxFilter={inboxFilter}
    />
  );
}
