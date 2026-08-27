"use client";

import { useState, useMemo } from "react";
import { CalendarClock, CheckCircle2, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import VisitReschedulePicker from "@/components/dashboard/visits/VisitReschedulePicker";
import { useSalesperson } from "./SalespersonProvider";
import {
  FOLLOWUP_OUTCOME_LABELS,
  FOLLOWUP_TYPE_LABELS,
  OUTCOMES_REQUIRING_NOTE,
  type SalespersonFollowUp,
  type SalespersonFollowUpOutcome,
  type SalespersonFollowUpType,
} from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";

function spSecondaryBtn(isLight: boolean) {
  return isLight
    ? "inline-flex h-9 items-center rounded-md border border-black/12 bg-white/80 px-4 text-[12px] font-medium text-[#111] hover:bg-white"
    : "inline-flex h-9 items-center rounded-md border border-white/15 bg-white/[0.04] px-4 text-[12px] font-medium text-[#e5e5e5] hover:bg-white/[0.08]";
}

type SuggestedField = { key: string; label: string; oldValue: string; newValue: string };
type NextActionChoice = "schedule_followup" | "no_further_action" | "schedule_site_visit" | "";
type PickerKind = "followup" | "site_visit" | null;

interface Props {
  followUp: SalespersonFollowUp;
  lead: SalesLead | null;
  onClose: () => void;
  /** Called after successful complete — useful to jump to Upcoming / Site Visits */
  onCompleted?: (info: { scheduledNext: boolean; scheduledSiteVisit: boolean }) => void;
}

function resolveNextFollowUpIso(plan: string, customIso: string | null): string | null {
  if (plan === "retry_2h") return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_today") return new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_tomorrow") return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_week") return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  if (plan === "custom" && customIso) return customIso;
  return null;
}

function formatPickerLabel(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export default function CompleteFollowUpModal({ followUp, lead, onClose, onCompleted }: Props) {
  const { isLight } = useDashboardTheme();
  const { completeFollowUp, buildSuggestedUpdates } = useSalesperson();
  const panel = dashPanel(isLight);

  const [outcome, setOutcome] = useState<SalespersonFollowUpOutcome | "">("");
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
  const [now] = useState(() => Date.now());

  const needsNote = outcome ? OUTCOMES_REQUIRING_NOTE.includes(outcome as SalespersonFollowUpOutcome) : false;
  const isNoContact = outcome === "unanswered" || outcome === "busy" || outcome === "switched_off";
  const hideNextAction = outcome === "not_interested";

  const suggestions: SuggestedField[] = useMemo(() => {
    if (!lead || !note.trim()) return [];
    return buildSuggestedUpdates(lead, note);
  }, [lead, note, buildSuggestedUpdates]);

  const customLabel = formatPickerLabel(customIso);
  const siteVisitLabel = formatPickerLabel(siteVisitIso);

  function validate(): string | null {
    if (!outcome) return "Please select an outcome.";
    if (needsNote && note.trim().length < 10) return "Please add a short note about what happened.";
    if (!hideNextAction && !nextAction) return "Choose a next action.";
    if (nextAction === "schedule_followup") {
      const iso = resolveNextFollowUpIso(retryPlan, customIso);
      if (!iso) {
        return retryPlan === "custom"
          ? "Pick a custom date and time from the calendar."
          : "Pick when the next follow-up should happen.";
      }
      if (new Date(iso).getTime() <= Date.now()) return "Next follow-up must be in the future.";
    }
    if (nextAction === "schedule_site_visit") {
      if (!siteVisitIso) return "Pick a site visit date and time from the calendar.";
      if (new Date(siteVisitIso).getTime() <= Date.now()) return "Site visit must be in the future.";
    }
    return null;
  }

  function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    const confirmedSuggestions = suggestions.filter((s) => pickedSuggestions[s.key] !== false);
    const nextFollowUpAt =
      nextAction === "schedule_followup" ? resolveNextFollowUpIso(retryPlan, customIso) : null;

    setTimeout(() => {
      completeFollowUp({
        followUpId: followUp.id,
        outcome: outcome as SalespersonFollowUpOutcome,
        note: note.trim(),
        suggestedUpdates: confirmedSuggestions,
        nextAction: hideNextAction ? "no_further_action" : (nextAction as Exclude<NextActionChoice, "">),
        nextFollowUpAt,
        nextFollowUpType: nextFuType,
        nextFollowUpReason: note.trim()
          ? `Follow-up after previous outcome (${FOLLOWUP_OUTCOME_LABELS[outcome as SalespersonFollowUpOutcome]}): ${note.trim().slice(0, 120)}`
          : undefined,
        siteVisitAt: nextAction === "schedule_site_visit" ? siteVisitIso : null,
      });
      setSaving(false);
      setSaved(true);
      const scheduledNext =
        !hideNextAction && nextAction === "schedule_followup" && Boolean(nextFollowUpAt);
      const scheduledSiteVisit =
        !hideNextAction && nextAction === "schedule_site_visit" && Boolean(siteVisitIso);
      setTimeout(() => {
        onCompleted?.({ scheduledNext, scheduledSiteVisit });
        onClose();
      }, 800);
    }, 400);
  }

  const scheduledLabel = new Date(followUp.scheduledAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
        <div className={cn(panel, "flex max-h-[90vh] w-full max-w-xl flex-col overflow-visible p-4")}>
          <div className="mb-4 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-400" />
              <div>
                <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Complete Follow-up</p>
                <p className={cn("text-[12px]", dashMuted(isLight))}>{followUp.leadName}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-[#888] hover:text-white transition-colors">
              <X size={18} />
            </button>
          </div>

          {saved ? (
            <div className="py-8 text-center">
              <div className="mb-2 text-[28px]">✓</div>
              <p className={cn("text-[15px] font-medium", dashText(isLight))}>Follow-up completed!</p>
              {nextAction === "schedule_followup" ? (
                <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>Next follow-up scheduled.</p>
              ) : null}
              {nextAction === "schedule_site_visit" && siteVisitLabel ? (
                <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>
                  Site visit booked for {siteVisitLabel}.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="min-h-0 space-y-3 overflow-y-auto pr-0.5">
              <div className={cn(
                "rounded-lg border px-3.5 py-3",
                isLight ? "border-black/12 bg-black/[0.04]" : "border-white/15 bg-white/[0.06]",
              )}>
                <p className={cn("text-[14px] font-semibold", dashText(isLight))}>{followUp.title}</p>
                <p className={cn("mt-1.5 text-[13px] font-medium", isLight ? "text-[#374151]" : "text-[#e5e5e5]")}>
                  Scheduled: {scheduledLabel}
                </p>
                {followUp.reason ? (
                  <p className={cn("mt-1.5 text-[13px] leading-snug", isLight ? "text-[#4b5563]" : "text-[#d4d4d4]")}>
                    {followUp.reason}
                  </p>
                ) : null}
              </div>

              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>1. What happened? *</p>
                <Select value={outcome} onValueChange={(v) => setOutcome((v as SalespersonFollowUpOutcome) || "")}>
                  <SelectTrigger className="h-9 w-full min-w-0">
                    <SelectValue placeholder="Select outcome" />
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    alignItemWithTrigger={false}
                    side="bottom"
                    sideOffset={6}
                    className="z-[80] max-h-[min(320px,var(--available-height))] min-w-[min(100vw-2rem,360px)]"
                  >
                    {(Object.entries(FOLLOWUP_OUTCOME_LABELS) as [SalespersonFollowUpOutcome, string][]).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="whitespace-normal py-2">{v}</SelectItem>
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
                    placeholder="e.g. Customer wants a loan. Budget around ₹1.5 crore..."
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
                          <span className="font-medium">{s.label}</span>: {s.oldValue} →{" "}
                          {s.key === "siteVisitAt" && /^\d{4}-\d{2}-\d{2}T/.test(s.newValue)
                            ? new Date(s.newValue).toLocaleString("en-IN")
                            : s.newValue}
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
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue placeholder="What should happen next?" />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                      <SelectItem value="schedule_followup">Schedule another follow-up</SelectItem>
                      <SelectItem value="schedule_site_visit">Schedule site visit</SelectItem>
                      <SelectItem value="no_further_action">No further action</SelectItem>
                    </SelectContent>
                  </Select>

                  {nextAction === "schedule_followup" ? (
                    <div className="space-y-2 rounded-lg border border-sky-500/25 bg-sky-500/10 p-3">
                      <p className={cn("text-[11px] font-medium", isLight ? "text-sky-800" : "text-sky-100")}>
                        New follow-up details
                      </p>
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
                          {customLabel ? (
                            <span className="font-medium">{customLabel}</span>
                          ) : (
                            <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {nextAction === "schedule_site_visit" ? (
                    <div className="space-y-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
                      <p className={cn("text-[11px] font-medium", isLight ? "text-emerald-800" : "text-emerald-100")}>
                        Book site visit for {followUp.leadName}
                      </p>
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
                        {siteVisitLabel ? (
                          <span className="font-medium">{siteVisitLabel}</span>
                        ) : (
                          <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                        )}
                      </button>
                      <p className={cn("text-[11px]", dashMuted(isLight))}>
                        Same calendar used for site visits. Visit will appear under Site Visits after you mark complete.
                      </p>
                    </div>
                  ) : null}

                  {nextAction === "no_further_action" ? (
                    <p className={cn("text-[11px]", dashMuted(isLight))}>
                      No new salesperson follow-up will be created.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
                  {error}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={onClose} className={spSecondaryBtn(isLight)}>Cancel</button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex h-9 items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-4 text-[12px] font-medium text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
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
        leadName={followUp.leadName}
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
