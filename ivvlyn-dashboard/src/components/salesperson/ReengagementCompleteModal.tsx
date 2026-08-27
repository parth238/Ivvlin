"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, X, Zap } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import VisitReschedulePicker from "@/components/dashboard/visits/VisitReschedulePicker";
import { useSalesperson } from "./SalespersonProvider";
import {
  FOLLOWUP_TYPE_LABELS,
  type SalespersonFollowUpType,
} from "@/lib/salesperson/followup-types";
import type { ContactOutcome, SalesLead } from "@/lib/salesperson/types";

function spSecondaryBtn(isLight: boolean) {
  return isLight
    ? "inline-flex h-9 items-center rounded-md border border-black/12 bg-white/80 px-4 text-[12px] font-medium text-[#111] hover:bg-white"
    : "inline-flex h-9 items-center rounded-md border border-white/15 bg-white/[0.04] px-4 text-[12px] font-medium text-[#e5e5e5] hover:bg-white/[0.08]";
}

type NextActionChoice = "schedule_followup" | "schedule_site_visit" | "no_further_action" | "";
type PickerKind = "followup" | "site_visit" | null;

const OUTCOMES: ContactOutcome[] = [
  "Answered",
  "Unanswered",
  "Busy",
  "Switched Off",
  "Call Rejected",
  "Requested Callback",
  "Already Contacted",
  "Not Interested",
];

function resolveFuIso(plan: string, customIso: string | null): string | null {
  if (plan === "retry_2h") return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_today") return new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_tomorrow") return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_week") return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  if (plan === "custom" && customIso) return customIso;
  return null;
}

function formatLabel(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

interface Props {
  lead: SalesLead;
  reengagementId?: string;
  onClose: () => void;
  onDone?: (info: { scheduledFollowUp: boolean; scheduledSiteVisit: boolean }) => void;
}

/** Complete a re-engaged lead contact: outcome → note → next action (FU / site visit). */
export default function ReengagementCompleteModal({ lead, reengagementId, onClose, onDone }: Props) {
  const { isLight } = useDashboardTheme();
  const {
    addContactNote,
    createFollowUp,
    createSiteVisit,
    buildSuggestedUpdates,
    markReengagementReviewed,
  } = useSalesperson();
  const panel = dashPanel(isLight);

  const [outcome, setOutcome] = useState<ContactOutcome | "">("");
  const [now] = useState(() => Date.now());
  const [note, setNote] = useState("");
  const [pickedSuggestions, setPickedSuggestions] = useState<Record<string, boolean>>({});
  const [nextAction, setNextAction] = useState<NextActionChoice>("");
  const [retryPlan, setRetryPlan] = useState("retry_tomorrow");
  const [customIso, setCustomIso] = useState<string | null>(null);
  const [siteVisitIso, setSiteVisitIso] = useState<string | null>(null);
  const [pickerKind, setPickerKind] = useState<PickerKind>(null);
  const [nextFuType, setNextFuType] = useState<SalespersonFollowUpType>("call");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const isNoContact = outcome === "Unanswered" || outcome === "Busy" || outcome === "Switched Off" || outcome === "Call Rejected";
  const hideNextAction = outcome === "Not Interested";
  const needsNote = outcome === "Answered" || outcome === "Already Contacted" || outcome === "Requested Callback";

  const suggestions = useMemo(() => {
    if (!note.trim()) return [];
    return buildSuggestedUpdates(lead, note);
  }, [lead, note, buildSuggestedUpdates]);

  const customLabel = formatLabel(customIso);
  const siteVisitLabel = formatLabel(siteVisitIso);

  function validate(): string | null {
    if (!outcome) return "Please select what happened on the call.";
    if (needsNote && note.trim().length < 10) return "Please add a short note about what happened.";
    if (!hideNextAction && !nextAction) return "Choose a next action.";
    if (nextAction === "schedule_followup") {
      const iso = resolveFuIso(retryPlan, customIso);
      if (!iso) return retryPlan === "custom" ? "Pick follow-up date & time from the calendar." : "Pick when to follow up.";
      if (new Date(iso).getTime() <= Date.now()) return "Follow-up must be in the future.";
    }
    if (nextAction === "schedule_site_visit") {
      if (!siteVisitIso) return "Pick a site visit date & time from the calendar.";
      if (new Date(siteVisitIso).getTime() <= Date.now()) return "Site visit must be in the future.";
    }
    return null;
  }

  function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    const confirmed = suggestions.filter((s) => pickedSuggestions[s.key] !== false);
    const nextFollowUpAt =
      nextAction === "schedule_followup" ? resolveFuIso(retryPlan, customIso) : null;

    const mappedNextAction =
      hideNextAction
        ? "Mark Not Interested" as const
        : nextAction === "schedule_followup"
          ? "Schedule Follow-up" as const
          : nextAction === "schedule_site_visit"
            ? "Schedule Site Visit" as const
            : "No Further Action" as const;

    setTimeout(() => {
      addContactNote({
        leadId: lead.leadId,
        outcome: outcome as ContactOutcome,
        note: note.trim(),
        nextAction: mappedNextAction,
        followUpAt: nextFollowUpAt,
        callbackAt: null,
        selectedSuggestions: confirmed,
      });

      if (nextAction === "schedule_followup" && nextFollowUpAt) {
        createFollowUp({
          leadId: lead.leadId,
          type: nextFuType,
          title: FOLLOWUP_TYPE_LABELS[nextFuType],
          reason: note.trim()
            ? `After re-engagement call (${outcome}): ${note.trim().slice(0, 120)}`
            : `Follow-up after re-engagement · ${outcome}`,
          scheduledAt: nextFollowUpAt,
          priority: "high",
        });
      }

      if (nextAction === "schedule_site_visit" && siteVisitIso) {
        createSiteVisit(
          lead.leadId,
          siteVisitIso,
          note.trim() || "Site visit booked after re-engagement call",
        );
      }

      if (reengagementId) markReengagementReviewed(reengagementId);

      setSaving(false);
      setSaved(true);
      setTimeout(() => {
        onDone?.({
          scheduledFollowUp: nextAction === "schedule_followup" && Boolean(nextFollowUpAt),
          scheduledSiteVisit: nextAction === "schedule_site_visit" && Boolean(siteVisitIso),
        });
        onClose();
      }, 800);
    }, 400);
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
        <div className={cn(panel, "flex max-h-[90vh] w-full max-w-xl flex-col overflow-visible p-4")}>
          <div className="mb-4 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap size={18} className="text-fuchsia-400" />
              <div>
                <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Complete · Re-engaged</p>
                <p className={cn("text-[12px]", dashMuted(isLight))}>{lead.name}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-[#888]"><X size={18} /></button>
          </div>

          {saved ? (
            <div className="py-8 text-center">
              <div className="mb-2 text-[28px]">✓</div>
              <p className={cn("text-[15px] font-medium", dashText(isLight))}>Contact logged!</p>
              {nextAction === "schedule_followup" ? (
                <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>Follow-up scheduled.</p>
              ) : null}
              {nextAction === "schedule_site_visit" && siteVisitLabel ? (
                <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>Site visit booked for {siteVisitLabel}.</p>
              ) : null}
            </div>
          ) : (
            <div className="min-h-0 space-y-3 overflow-y-auto pr-0.5">
              <div className={cn(
                "rounded-lg border px-3.5 py-3",
                isLight ? "border-fuchsia-300/40 bg-fuchsia-500/8" : "border-fuchsia-400/25 bg-fuchsia-500/10",
              )}>
                <p className={cn("text-[13px] font-medium", dashText(isLight))}>
                  Customer replied via Vaani — log what happened on your call.
                </p>
                {lead.conversationSummary ? (
                  <p className={cn("mt-1.5 text-[12px] leading-snug", dashSubtext(isLight))}>
                    {lead.conversationSummary}
                  </p>
                ) : null}
              </div>

              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>1. What happened? *</p>
                <Select value={outcome} onValueChange={(v) => setOutcome((v as ContactOutcome) || "")}>
                  <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Select outcome" /></SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                    {OUTCOMES.map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {outcome && !isNoContact ? (
                <div>
                  <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>
                    Note {needsNote ? "*" : "(optional)"}
                  </p>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Spoke after WhatsApp reply — wants 3 BHK, budget 1.8 Cr…"
                    rows={3}
                    className={cn(
                      "w-full rounded-lg border px-3 py-2 text-sm",
                      isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                    )}
                  />
                </div>
              ) : null}

              {suggestions.length > 0 && note.trim().length >= 8 ? (
                <div className={cn(
                  "rounded-lg border p-3",
                  isLight ? "border-violet-300/40 bg-violet-500/8" : "border-violet-400/25 bg-violet-500/10",
                )}>
                  <p className={cn("mb-2 text-[12px] font-semibold", isLight ? "text-violet-800" : "text-violet-100")}>
                    Lead fields detected — will update automatically
                  </p>
                  <div className="space-y-1">
                    {suggestions.map((s) => (
                      <label
                        key={s.key}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 text-[11px]",
                          isLight ? "border-black/10 bg-white/80 text-[#374151]" : "border-white/10 bg-black/20 text-[#ddd]",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={pickedSuggestions[s.key] !== false}
                          onChange={(e) => setPickedSuggestions((p) => ({ ...p, [s.key]: e.target.checked }))}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-medium">{s.label}</span>: {s.oldValue} → {s.newValue}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              {outcome && !hideNextAction ? (
                <div className="space-y-2">
                  <p className={cn("text-[12px] font-medium", dashSubtext(isLight))}>2. Next action *</p>
                  <Select value={nextAction} onValueChange={(v) => setNextAction((v as NextActionChoice) || "")}>
                    <SelectTrigger className="h-9 w-full"><SelectValue placeholder="What should happen next?" /></SelectTrigger>
                    <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                      <SelectItem value="schedule_followup">Schedule follow-up</SelectItem>
                      <SelectItem value="schedule_site_visit">Schedule site visit</SelectItem>
                      <SelectItem value="no_further_action">No further action</SelectItem>
                    </SelectContent>
                  </Select>

                  {nextAction === "schedule_followup" ? (
                    <div className="space-y-2 rounded-lg border border-sky-500/25 bg-sky-500/10 p-3">
                      <Select value={nextFuType} onValueChange={(v) => setNextFuType((v as SalespersonFollowUpType) || "call")}>
                        <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                        <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[260px]">
                          {(Object.entries(FOLLOWUP_TYPE_LABELS) as [SalespersonFollowUpType, string][]).map(([k, v]) => (
                            <SelectItem key={k} value={k}>{v}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={retryPlan} onValueChange={(v) => setRetryPlan(v ?? "retry_tomorrow")}>
                        <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                        <SelectContent alignItemWithTrigger={false} className="z-[80]">
                          <SelectItem value="retry_2h">In 2 hours</SelectItem>
                          <SelectItem value="retry_today">Later today</SelectItem>
                          <SelectItem value="retry_tomorrow">Tomorrow</SelectItem>
                          <SelectItem value="retry_week">In 1 week</SelectItem>
                          <SelectItem value="custom">Pick from calendar</SelectItem>
                        </SelectContent>
                      </Select>
                      {retryPlan === "custom" ? (
                        <button
                          type="button"
                          onClick={() => setPickerKind("followup")}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                            isLight
                              ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                              : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                          )}
                        >
                          <CalendarClock size={15} className="shrink-0 text-sky-400" />
                          {customLabel ? <span className="font-medium">{customLabel}</span> : (
                            <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {nextAction === "schedule_site_visit" ? (
                    <div className="space-y-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
                      <button
                        type="button"
                        onClick={() => setPickerKind("site_visit")}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                          isLight
                            ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                            : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                        )}
                      >
                        <CalendarClock size={15} className="shrink-0 text-emerald-400" />
                        {siteVisitLabel ? <span className="font-medium">{siteVisitLabel}</span> : (
                          <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{error}</p>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={onClose} className={spSecondaryBtn(isLight)}>Cancel</button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-md border px-4 text-[12px] font-medium transition disabled:opacity-50",
                    isLight
                      ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857] hover:bg-emerald-500/20"
                      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25",
                  )}
                >
                  <CheckCircle2 size={14} />
                  {saving ? "Saving…" : "Mark complete"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <VisitReschedulePicker
        open={pickerKind !== null}
        initialTimestamp={
          pickerKind === "site_visit"
            ? (siteVisitIso ? new Date(siteVisitIso).getTime() : now + 24 * 60 * 60_000)
            : (customIso ? new Date(customIso).getTime() : now + 24 * 60 * 60_000)
        }
        leadName={lead.name}
        onClose={() => setPickerKind(null)}
        onConfirm={(iso) => {
          if (pickerKind === "site_visit") setSiteVisitIso(iso);
          else setCustomIso(iso);
          setPickerKind(null);
          setError("");
        }}
      />
    </>
  );
}
