"use client";

import { formatDistanceToNow } from "date-fns";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, RefreshCw, Zap } from "lucide-react";
import type { CrmSyncState } from "@/lib/dashboard/crm-sync";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import {
  dashCard,
  dashMuted,
  dashSubtext,
  dashText,
} from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import Link from "next/link";

type Props = {
  clientId: string;
  showVaaniLab?: boolean;
  initialState?: CrmSyncState;
};

const EMPTY_STATE: CrmSyncState = {
  successRate: 100,
  total30d: 0,
  ok30d: 0,
  zohoLinkedLeads: 0,
  recent: [],
  recentLeads: [],
};

function okStatus(s: string | null) {
  const x = String(s ?? "").toLowerCase();
  return x === "success" || x === "ok" || x === "completed";
}

function formatLeadLabel(name: string | null, leadId: string) {
  const cleanName = String(name ?? "").trim();
  return cleanName ? `${cleanName} · ${leadId}` : leadId;
}

export default function CrmSyncClient({ clientId, showVaaniLab = false, initialState }: Props) {
  const { isLight } = useDashboardTheme();
  const [state, setState] = useState(initialState ?? EMPTY_STATE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(() => new Date());
  const refreshTimerRef = useRef<number | null>(null);

  const { successRate, total30d, ok30d, zohoLinkedLeads, recent, recentLeads } = state;
  const live = successRate >= 95 || total30d === 0;
  const latestSyncAt = useMemo(() => {
    const candidates = [
      ...recent.map((r) => r.created_at),
      ...recentLeads.map((r) => r.created_at),
    ].filter(Boolean);
    if (!candidates.length) return null;
    return candidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
  }, [recent, recentLeads]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard/crm-sync", { cache: "no-store" });
      const data = (await res.json()) as ({ ok: true } & CrmSyncState) | { ok: false; message?: string };
      if (data.ok) {
        setState({
          successRate: data.successRate,
          total30d: data.total30d,
          ok30d: data.ok30d,
          zohoLinkedLeads: data.zohoLinkedLeads,
          recent: data.recent,
          recentLeads: data.recentLeads,
        });
        setLastUpdatedAt(new Date());
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      void refresh();
    }, 700);
  }, [refresh]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refresh();
    }, 8000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (!clientId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`crm-sync-${clientId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "leads",
          filter: `client_id=eq.${clientId}`,
        },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "leads",
          filter: `client_id=eq.${clientId}`,
        },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "sync_logs",
        },
        scheduleRefresh,
      );

    channel.subscribe();
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [clientId, scheduleRefresh]);

  const panel = cn(dashCard(isLight), "overflow-hidden");
  const tableHead = cn(
    "grid gap-3 border-b px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] max-md:hidden",
    isLight ? "border-black/10 text-[#6f7377]" : "border-white/[0.06] text-[#525252]",
  );
  const rowBorder = isLight ? "divide-black/8" : "divide-white/[0.06]";
  const rowHover = isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.02]";

  return (
    <div className="space-y-6 sm:space-y-10">
      <div
        className={cn(
          "relative overflow-hidden rounded-3xl border p-4 sm:p-8 md:p-10",
          isLight
            ? "border-black/10 bg-gradient-to-br from-white via-[#f7f8f8] to-[#e8eaec]"
            : "border-violet-500/20 bg-gradient-to-br from-violet-950/40 via-[#0a0a0a] to-[#050508]",
        )}
      >
        {!isLight ? (
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
        ) : null}
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium uppercase tracking-wider",
                isLight
                  ? "border-black/12 bg-black/[0.04] text-[#303236]"
                  : "border-violet-400/30 bg-violet-500/10 text-violet-200",
              )}
            >
              <Zap className="size-3.5" />
              SellXpert · Live bridge
            </div>
            <h2 className={cn("mt-4 text-[22px] font-semibold tracking-tight sm:text-[28px] md:text-[34px]", dashText(isLight))}>
              {live ? "100% synced & live" : `${successRate}% healthy syncs`}
            </h2>
            <p className={cn("mt-3 max-w-xl text-[14px] leading-relaxed", dashSubtext(isLight))}>
              Every lead touch is journaled here. {ok30d} of {total30d} CRM events in the last 30 days completed
              cleanly. {zohoLinkedLeads || recentLeads.length} leads synced with SellXpert CRM.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div
              className={cn(
                "rounded-2xl border px-4 py-3 sm:px-5 sm:py-4",
                isLight ? "border-black/10 bg-white/80" : "border-white/[0.08] bg-black/40 backdrop-blur-sm",
              )}
            >
              <p className={cn("text-[10px] font-semibold uppercase tracking-[0.14em]", dashMuted(isLight))}>
                30d events
              </p>
              <p className={cn("mt-1 text-[26px] font-light tabular-nums", dashText(isLight))}>{total30d}</p>
            </div>
            <div
              className={cn(
                "rounded-2xl border px-4 py-3 sm:px-5 sm:py-4",
                isLight ? "border-emerald-600/25 bg-emerald-50" : "border-emerald-500/20 bg-emerald-950/20",
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-[0.14em]",
                  isLight ? "text-emerald-800" : "text-emerald-400/80",
                )}
              >
                Succeeded
              </p>
              <p
                className={cn(
                  "mt-1 text-[26px] font-light tabular-nums",
                  isLight ? "text-emerald-900" : "text-emerald-200",
                )}
              >
                {ok30d}
              </p>
            </div>
            <div
              className={cn(
                "rounded-2xl border px-4 py-3 sm:px-5 sm:py-4",
                isLight ? "border-sky-600/25 bg-sky-50" : "border-sky-500/20 bg-sky-950/20",
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-[0.14em]",
                  isLight ? "text-sky-800" : "text-sky-400/80",
                )}
              >
                SellXpert leads
              </p>
              <p
                className={cn(
                  "mt-1 text-[26px] font-light tabular-nums",
                  isLight ? "text-sky-900" : "text-sky-100",
                )}
              >
                {zohoLinkedLeads || recentLeads.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {showVaaniLab ? (
        <section className={cn(panel, "flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between")}>
          <div>
            <p className={cn("text-[10px] font-semibold uppercase tracking-[0.16em]", isLight ? "text-violet-700" : "text-violet-300")}>Saarthak Singapore Group</p>
            <h3 className={cn("mt-1 text-[17px] font-semibold", dashText(isLight))}>Vaani Voice Lab</h3>
            <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>Test the project-scoped Vaani agent from your CRM workspace.</p>
          </div>
          <Link href="/dashboard/voice-lab" className="inline-flex shrink-0 items-center justify-center rounded-lg bg-violet-600 px-4 py-2 text-[12px] font-medium text-white transition hover:bg-violet-500">
            Open Vaani Voice Lab
          </Link>
        </section>
      ) : null}

      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className={cn("text-[15px] font-medium", dashText(isLight))}>Recent sync activity</h3>
            <p className={cn("text-[12px]", dashMuted(isLight))}>Newest first · tenant-scoped via your leads</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] transition",
              isLight
                ? "border-black/12 bg-white text-[#303236] hover:border-black/20 hover:text-[#111]"
                : "border-white/[0.08] bg-white/[0.04] text-[#a3a3a3] hover:border-white/[0.16] hover:text-white",
            )}
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
            {latestSyncAt
              ? `Live · ${formatDistanceToNow(new Date(latestSyncAt), { addSuffix: true })}`
              : `Checked ${formatDistanceToNow(lastUpdatedAt, { addSuffix: true })}`}
          </button>
        </div>

        <div className={panel}>
          <div className={cn(tableHead, "grid-cols-[1fr_1fr_0.8fr_auto]")}>
            <span>Lead</span>
            <span>Event</span>
            <span>Status</span>
            <span className="text-right">When</span>
          </div>
          <ul className={cn("divide-y", rowBorder)}>
            {recent.length === 0 ? (
              <li className={cn("px-4 py-12 text-center text-[13px]", dashMuted(isLight))}>
                No sync rows yet — they appear as SellXpert webhooks and workers process updates.
              </li>
            ) : (
              recent.map((r) => (
                <li key={r.id} className={cn("px-4 py-4", rowHover)}>
                  <div className="grid gap-2 md:grid-cols-[1fr_1fr_0.8fr_auto] md:items-center">
                    <div className={cn("font-mono text-[12px]", dashSubtext(isLight))}>{r.lead_id}</div>
                    <div className={cn("text-[13px]", dashText(isLight))}>
                      {(r.integration ?? "CRM").toUpperCase()} · {r.event_type ?? "—"}
                      {r.project_name ? (
                        <span className={cn("ml-2", dashMuted(isLight))}>· {r.project_name}</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      {okStatus(r.status) ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            isLight
                              ? "border-emerald-600/30 bg-emerald-50 text-emerald-800"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
                          )}
                        >
                          <CheckCircle2 className="size-3" />
                          {r.status ?? "ok"}
                        </span>
                      ) : (
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px]",
                            isLight
                              ? "border-amber-600/30 bg-amber-50 text-amber-900"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-200",
                          )}
                        >
                          {r.status ?? "issue"}
                        </span>
                      )}
                    </div>
                    <div className={cn("text-right text-[11px]", dashMuted(isLight))}>
                      {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                    </div>
                    {r.error_message ? (
                      <p
                        className={cn(
                          "md:col-span-4 text-[11px]",
                          isLight ? "text-amber-800" : "text-amber-200/90",
                        )}
                      >
                        {r.error_message}
                      </p>
                    ) : null}
                    {r.lead_name || r.zoho_lead_id ? (
                      <p className={cn("md:col-span-4 text-[11px]", dashMuted(isLight))}>
                        {r.lead_name ? formatLeadLabel(r.lead_name, r.lead_id) : r.lead_id}
                        {r.zoho_lead_id ? ` · SellXpert ${r.zoho_lead_id}` : ""}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className={cn("text-[15px] font-medium", dashText(isLight))}>SellXpert-linked leads</h3>
            <p className={cn("text-[12px]", dashMuted(isLight))}>Live leads created or linked in SellXpert</p>
          </div>
        </div>

        <div className={panel}>
          <div className={cn(tableHead, "grid-cols-[1fr_1fr_1fr_auto]")}>
            <span>Lead</span>
            <span>Project</span>
            <span>SellXpert ID</span>
            <span className="text-right">Created</span>
          </div>
          <ul className={cn("divide-y", rowBorder)}>
            {recentLeads.length === 0 ? (
              <li className={cn("px-4 py-10 text-center text-[13px]", dashMuted(isLight))}>
                No SellXpert-linked leads yet. New CRM-created leads will appear here automatically.
              </li>
            ) : (
              recentLeads.map((lead) => (
                <li key={lead.id} className={cn("px-4 py-4", rowHover)}>
                  <div className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto] md:items-center">
                    <div>
                      <p className={cn("text-[13px] font-medium", dashText(isLight))}>
                        {lead.name?.trim() || "Lead"}
                      </p>
                      <p className={cn("font-mono text-[11px]", dashMuted(isLight))}>{lead.lead_id}</p>
                    </div>
                    <div className={cn("text-[13px]", dashSubtext(isLight))}>{lead.project_name ?? "—"}</div>
                    <div
                      className={cn(
                        "font-mono text-[12px]",
                        isLight ? "text-sky-800" : "text-sky-200",
                      )}
                    >
                      {lead.zoho_lead_id ?? "pending"}
                    </div>
                    <div className={cn("text-right text-[11px]", dashMuted(isLight))}>
                      {formatDistanceToNow(new Date(lead.created_at), { addSuffix: true })}
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>

      <p className={cn("text-center text-[11px]", dashMuted(isLight))}>
        IVVLIN pipes WhatsApp &amp; Instagram into your stack — this page reflects your production sync log.
      </p>
    </div>
  );
}
