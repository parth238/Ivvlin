"use client";

import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import VisitReschedulePicker from "@/components/dashboard/visits/VisitReschedulePicker";
import { useSalesperson } from "./SalespersonProvider";
import type { SalespersonFollowUp } from "@/lib/salesperson/followup-types";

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

interface Props {
  followUp: SalespersonFollowUp;
  onClose: () => void;
}

export default function RescheduleFollowUpModal({ followUp, onClose }: Props) {
  const { isLight } = useDashboardTheme();
  const { rescheduleFollowUp } = useSalesperson();
  const panel = dashPanel(isLight);

  const [reason, setReason] = useState("");
  const [pickedIso, setPickedIso] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const oldTime = new Date(followUp.scheduledAt).toLocaleString("en-IN", {
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });

  const newTimeLabel = pickedIso
    ? new Date(pickedIso).toLocaleString("en-IN", {
        day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
      })
    : null;

  function validate(): string | null {
    if (!pickedIso) return "Please pick a new date and time.";
    if (new Date(pickedIso).getTime() <= Date.now()) return "New time must be in the future.";
    if (!reason.trim()) return "Please give a reason for rescheduling.";
    return null;
  }

  function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setTimeout(() => {
      rescheduleFollowUp({
        followUpId: followUp.id,
        newScheduledAt: pickedIso!,
        reason: reason.trim(),
      });
      setSaving(false);
      setSaved(true);
      setTimeout(onClose, 700);
    }, 400);
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
        <div className={cn(panel, "w-full max-w-md p-4")}>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-sky-400" />
              <div>
                <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Reschedule Follow-up</p>
                <p className={cn("text-[12px]", dashMuted(isLight))}>{followUp.leadName}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-[#888]"><X size={18} /></button>
          </div>

          {saved ? (
            <div className="py-6 text-center">
              <p className={cn("text-[15px] font-medium", dashText(isLight))}>Follow-up rescheduled!</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className={cn(
                "rounded-lg border px-3 py-2 text-[13px]",
                isLight ? "border-amber-500/30 bg-amber-500/10 text-[#92400e]" : "border-amber-400/30 bg-amber-500/10 text-amber-100",
              )}>
                Previous time: <span className="font-semibold">{oldTime}</span>
              </div>

              <div>
                <p className={cn("mb-1.5 text-[12px] font-medium", dashSubtext(isLight))}>New date & time *</p>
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
                  <CalendarClock size={15} className="shrink-0 text-sky-400" />
                  {newTimeLabel ? (
                    <span className="font-medium">{newTimeLabel}</span>
                  ) : (
                    <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                  )}
                </button>
              </div>

              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Reason for rescheduling *</p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Customer requested an evening callback"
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
                  {saving ? "Saving…" : "Reschedule"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <VisitReschedulePicker
        open={pickerOpen}
        initialTimestamp={pickedIso ? new Date(pickedIso).getTime() : new Date(followUp.scheduledAt).getTime()}
        leadName={followUp.leadName}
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
