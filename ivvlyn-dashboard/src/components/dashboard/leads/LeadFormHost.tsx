"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import LeadFormDialog, {
  emptyLeadForm,
  type LeadFormState,
} from "@/components/dashboard/leads/LeadFormDialog";
import type { LeadFormProjectOption } from "@/lib/leads/lead-form-options";

export const LEAD_FORM_EVENT = "ivvlyn:lead-form";

export type LeadFormEventDetail = {
  mode: "add" | "edit";
  initial?: LeadFormState;
};

/** Open add/edit lead without touching the heavy leads table React tree. */
export function openLeadForm(detail: LeadFormEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LEAD_FORM_EVENT, { detail }));
}

type Props = {
  projects: LeadFormProjectOption[];
  showAddButton?: boolean;
  className?: string;
};

export default function LeadFormHost({ projects, showAddButton = true, className }: Props) {
  const router = useRouter();
  const [mounted] = useState(() => typeof window !== "undefined");
  const [open, setOpen] = useState<"add" | "edit" | null>(null);
  const [initial, setInitial] = useState<LeadFormState>(() => emptyLeadForm());

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<LeadFormEventDetail>).detail;
      if (!detail?.mode) return;
      setInitial(detail.initial ?? emptyLeadForm());
      setOpen(detail.mode);
    };
    window.addEventListener(LEAD_FORM_EVENT, onOpen);
    return () => window.removeEventListener(LEAD_FORM_EVENT, onOpen);
  }, []);

  // Freeze paint of the huge leads list while the dialog is open (no React re-render of rows).
  useEffect(() => {
    if (open) {
      document.documentElement.setAttribute("data-lead-form-open", "1");
    } else {
      document.documentElement.removeAttribute("data-lead-form-open");
    }
    return () => document.documentElement.removeAttribute("data-lead-form-open");
  }, [open]);

  const close = useCallback(() => setOpen(null), []);

  const onSaved = useCallback(() => {
    setOpen(null);
    requestAnimationFrame(() => {
      startTransition(() => {
        router.refresh();
      });
    });
  }, [router]);

  const dialog =
    mounted && open
      ? createPortal(
          <LeadFormDialog
            key={`${open}-${initial.lead_id ?? "new"}-${initial.phone}`}
            mode={open}
            initial={initial}
            projects={projects}
            onClose={close}
            onSaved={onSaved}
          />,
          document.body,
        )
      : null;

  return (
    <>
      {showAddButton ? (
        <button
          type="button"
          onClick={() => openLeadForm({ mode: "add", initial: emptyLeadForm() })}
          className={
            className ??
            "inline-flex items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/15 px-3 py-2 text-[11px] font-medium text-violet-100 hover:bg-violet-500/25"
          }
        >
          <Plus size={13} />
          Add lead
        </button>
      ) : null}
      {dialog}
    </>
  );
}
