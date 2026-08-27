"use client";

import { useState } from "react";
import { X, CalendarClock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import VisitReschedulePicker from "@/components/dashboard/visits/VisitReschedulePicker";
import { useSalesperson, type CreateFollowUpPayload } from "./SalespersonProvider";
import { FOLLOWUP_TYPE_LABELS, type SalespersonFollowUpType, type SalespersonFollowUpPriority } from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";

function spPrimaryBtn(isLight: boolean) {
  return isLight
    ? "dash-premium-button inline-flex h-9 items-center rounded-md px-4 text-[12px] font-medium transition-colors"
    : "inline-flex h-9 items-center rounded-md border border-[#555] bg-gradient-to-b from-[#4e4e4e] to-[#2c2c2c] px-4 text-[12px] font-medium text-[#f3f3f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.5)] transition hover:from-[#5a5a5a] hover:to-[#333]";
}
function spSecondaryBtn(isLight: boolean) {
  return isLight
    ? "inline-flex h-9 items-center rounded-md border border-black/12 bg-white/80 px-4 text-[12px] font-medium text-[#111] hover:bg-white"
    : "inline-flex h-9 items-center rounded-md border border-white/15 bg-white/[0.04] px-4 text-[12px] font-medium text-[#e5e5e5] hover:bg-white/[0.08]";
}

const PRIORITY_OPTIONS: { value: SalespersonFollowUpPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const REMINDER_OPTIONS = [
  { value: "none", label: "No reminder" },
  { value: "15m", label: "15 minutes before" },
  { value: "30m", label: "30 minutes before" },
  { value: "1h", label: "1 hour before" },
  { value: "2h", label: "2 hours before" },
  { value: "1d", label: "1 day before" },
];

function calcReminderAt(scheduledAt: string, reminder: string): string | undefined {
  if (!reminder || reminder === "none" || !scheduledAt) return undefined;
  const ts = new Date(scheduledAt).getTime();
  if (Number.isNaN(ts)) return undefined;
  const offsets: Record<string, number> = {
    "15m": 15 * 60_000,
    "30m": 30 * 60_000,
    "1h": 60 * 60_000,
    "2h": 2 * 60 * 60_000,
    "1d": 24 * 60 * 60_000,
  };
  const off = offsets[reminder];
  if (!off) return undefined;
  return new Date(ts - off).toISOString();
}

interface Props {
  lead: SalesLead;
  onClose: () => void;
  onSaved?: () => void;
}

export default function ScheduleFollowUpModal({ lead, onClose, onSaved }: Props) {
  const { isLight } = useDashboardTheme();
  const [now] = useState(() => Date.now());
  const { createFollowUp, spFollowUps } = useSalesperson();
  const panel = dashPanel(isLight);

  const [type, setType] = useState<SalespersonFollowUpType>("call");
  const [customTitle, setCustomTitle] = useState("");
  const [reason, setReason] = useState("");
  const [pickedIso, setPickedIso] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [priority, setPriority] = useState<SalespersonFollowUpPriority>("medium");
  const [reminder, setReminder] = useState("30m");
  const [internalNote, setInternalNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const pickedLabel = pickedIso
    ? new Date(pickedIso).toLocaleString("en-IN", {
        day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
      })
    : null;

  function validate(): string | null {
    if (!pickedIso) return "Please pick a date and time.";
    if (new Date(pickedIso).getTime() <= Date.now()) return "Follow-up time must be in the future.";
    if (!reason.trim()) return "Please provide a reason for this follow-up.";
    if (type === "custom" && !customTitle.trim()) return "Please enter a custom title.";

    const dup = spFollowUps.find(
      (f) =>
        f.leadId === lead.leadId &&
        f.scheduledAt.slice(0, 16) === pickedIso.slice(0, 16) &&
        (f.status === "scheduled" || f.status === "due"),
    );
    if (dup) return "A follow-up is already scheduled for this lead at the same time.";
    return null;
  }

  function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setError("");

    const title = type === "custom" ? customTitle.trim() : FOLLOWUP_TYPE_LABELS[type];
    const payload: CreateFollowUpPayload = {
      leadId: lead.leadId,
      type,
      title,
      reason: reason.trim(),
      scheduledAt: pickedIso!,
      reminderAt: calcReminderAt(pickedIso!, reminder),
      priority,
      note: internalNote.trim() || undefined,
    };

    setTimeout(() => {
      createFollowUp(payload);
      setSaving(false);
      setSaved(true);
      setTimeout(() => { onSaved?.(); onClose(); }, 800);
    }, 400);
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
        <div className={cn(panel, "flex max-h-[90vh] w-full max-w-xl flex-col overflow-visible p-4")}>
          <div className="mb-4 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-violet-400" />
              <p className={cn("text-[16px] font-semibold", dashText(isLight))}>
                Schedule Follow-up · {lead.name}
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-[#888] hover:text-white transition-colors">
              <X size={18} />
            </button>
          </div>

          {saved ? (
            <div className="py-8 text-center">
              <div className="mb-2 text-[28px]">✓</div>
              <p className={cn("text-[15px] font-medium", dashText(isLight))}>Follow-up scheduled!</p>
              <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>
                {FOLLOWUP_TYPE_LABELS[type]} · {pickedLabel}
              </p>
            </div>
          ) : (
            <div className="min-h-0 space-y-3 overflow-y-auto pr-0.5">
              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Follow-up type *</p>
                <Select value={type} onValueChange={(v) => setType((v as SalespersonFollowUpType) || "call")}>
                  <SelectTrigger className="h-9 w-full min-w-0"><SelectValue /></SelectTrigger>
                  <SelectContent
                    align="start"
                    alignItemWithTrigger={false}
                    side="bottom"
                    sideOffset={6}
                    className="z-[80] max-h-[min(280px,var(--available-height))] min-w-[min(100vw-2rem,360px)]"
                  >
                    {(Object.entries(FOLLOWUP_TYPE_LABELS) as [SalespersonFollowUpType, string][]).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="whitespace-normal py-2">{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {type === "custom" ? (
                <div>
                  <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Custom title *</p>
                  <Input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Discuss flat on 7th floor"
                  />
                </div>
              ) : null}

              <div>
                <p className={cn("mb-1.5 text-[12px] font-medium", dashSubtext(isLight))}>Date & time *</p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                    isLight
                      ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                      : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                  )}
                >
                  <CalendarClock size={15} className="shrink-0 text-violet-400" />
                  {pickedLabel ? (
                    <span className="font-medium">{pickedLabel}</span>
                  ) : (
                    <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                  )}
                </button>
              </div>

              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Reason *</p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this follow-up needed?"
                  rows={2}
                  className={cn(
                    "w-full rounded-lg border px-3 py-2 text-sm",
                    isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Priority</p>
                  <Select value={priority} onValueChange={(v) => setPriority((v as SalespersonFollowUpPriority) || "medium")}>
                    <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[160px]">
                      {PRIORITY_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Reminder</p>
                  <Select value={reminder} onValueChange={(v) => setReminder(v ?? "30m")}>
                    <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[200px]">
                      {REMINDER_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Internal note (optional)</p>
                <textarea
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="Private reminder for yourself — not sent to the customer"
                  rows={2}
                  className={cn(
                    "w-full rounded-lg border px-3 py-2 text-sm",
                    isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                  )}
                />
              </div>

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
                  className={cn(spPrimaryBtn(isLight), "disabled:opacity-50")}
                >
                  {saving ? "Saving…" : "Schedule follow-up"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <VisitReschedulePicker
        open={pickerOpen}
        initialTimestamp={pickedIso ? new Date(pickedIso).getTime() : now + 60 * 60_000}
        leadName={lead.name}
        onClose={() => setPickerOpen(false)}
        onConfirm={(iso) => {
          setPickedIso(iso);
          setPickerOpen(false);
          setError("");
        }}
      />
    </>
  );
}
