"use client";

import { useState } from "react";
import { StickyNote, X } from "lucide-react";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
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

/** Private salesperson reminder on a follow-up — does not complete it or update lead fields. */
export default function InternalFollowUpNoteModal({ followUp, onClose }: Props) {
  const { isLight } = useDashboardTheme();
  const { addInternalNoteToFollowUp } = useSalesperson();
  const panel = dashPanel(isLight);
  const [text, setText] = useState(followUp.internalNote || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function handleSave() {
    if (!text.trim()) {
      setError("Write something to remember.");
      return;
    }
    setSaving(true);
    setTimeout(() => {
      addInternalNoteToFollowUp(followUp.id, text.trim());
      setSaving(false);
      onClose();
    }, 250);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
      <div className={cn(panel, "w-full max-w-md p-4")}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote size={16} className="text-amber-300" />
            <div>
              <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Internal note</p>
              <p className={cn("text-[12px]", dashMuted(isLight))}>{followUp.leadName}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-[#888]"><X size={18} /></button>
        </div>

        <p className={cn("mb-2 text-[11px]", dashSubtext(isLight))}>
          Private reminder for you only — not sent to the customer, and does not complete this follow-up.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="e.g. Ask about co-applicant docs before calling…"
          className={cn(
            "w-full rounded-lg border px-3 py-2 text-sm",
            isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
          )}
        />
        {error ? (
          <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
            {error}
          </p>
        ) : null}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={spSecondaryBtn(isLight)}>Cancel</button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={cn(spPrimaryBtn(isLight), "disabled:opacity-50")}
          >
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </div>
    </div>
  );
}
