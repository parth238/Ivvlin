"use client";

import { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LEAD_SOURCE_OPTIONS,
  canonicalizeLeadSource,
  type LeadFormProjectOption,
} from "@/lib/leads/lead-form-options";

export type LeadFormState = {
  lead_id?: string;
  name: string;
  phone: string;
  email: string;
  budget: string;
  loan_required: string;
  property_interest: string;
  primary_project_name: string;
  bhk_preference: string;
  location_preference: string;
  source: string;
  source_other: string;
  assigned_to: string;
  message: string;
  internal_note: string;
};

export function emptyLeadForm(): LeadFormState {
  return {
    name: "",
    phone: "",
    email: "",
    budget: "",
    loan_required: "Unknown",
    property_interest: "",
    primary_project_name: "",
    bhk_preference: "",
    location_preference: "",
    source: "Manual",
    source_other: "",
    assigned_to: "",
    message: "",
    internal_note: "",
  };
}

const FIELD_INPUT =
  "h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-[13px] text-[#111111] shadow-sm outline-none placeholder:text-neutral-400 focus:border-neutral-500 focus:ring-2 focus:ring-black/10 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#8b8b8b]";

type Props = {
  mode: "add" | "edit";
  initial: LeadFormState;
  projects: LeadFormProjectOption[];
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
};

export default function LeadFormDialog({
  mode,
  initial,
  projects,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const sourceCanon = canonicalizeLeadSource(initial.source);
  const knownSource = (LEAD_SOURCE_OPTIONS as readonly string[]).includes(sourceCanon);
  const initialSource = knownSource ? sourceCanon : "Other";
  const initialSourceOther = knownSource
    ? ""
    : String(initial.source || initial.source_other || "").trim();

  // Selects stay controlled; text fields are uncontrolled so typing never re-renders the dialog.
  const [project, setProject] = useState(initial.primary_project_name || "");
  const [assignedTo, setAssignedTo] = useState(initial.assigned_to || "");
  const [source, setSource] = useState(initialSource);
  const [loanRequired, setLoanRequired] = useState(initial.loan_required || "Unknown");
  const [showMore, setShowMore] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const sourceOtherRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const bhkRef = useRef<HTMLInputElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);

  const projectLabels = useMemo(() => {
    const labels = projects
      .map((p) => String(p.display_name || p.name || "").trim())
      .filter(Boolean);
    return [...new Set(labels)].sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const salespersonOptions = useMemo(() => {
    const names = projects
      .map((p) => String(p.salesperson_name || "").trim())
      .filter(Boolean);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [projects]);

  function onProjectChange(next: string) {
    const match = projects.find(
      (p) =>
        String(p.display_name || "").trim() === next || String(p.name || "").trim() === next,
    );
    setProject(next);
    if (match?.salesperson_name?.trim()) {
      setAssignedTo(match.salesperson_name.trim());
    }
  }

  function readForm(): LeadFormState {
    const note = noteRef.current?.value?.trim() || "";
    return {
      lead_id: initial.lead_id,
      name: nameRef.current?.value ?? "",
      phone: phoneRef.current?.value ?? "",
      email: emailRef.current?.value ?? "",
      budget: budgetRef.current?.value ?? "",
      loan_required: loanRequired,
      property_interest: project,
      primary_project_name: project,
      bhk_preference: bhkRef.current?.value ?? "",
      location_preference: locationRef.current?.value ?? "",
      source,
      source_other: sourceOtherRef.current?.value ?? "",
      assigned_to: assignedTo,
      message: note,
      internal_note: note,
    };
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const form = readForm();
      const name = form.name.trim();
      const phone = form.phone.trim();
      if (!name) {
        setError("Name is required");
        return;
      }
      if (phone.replace(/\D/g, "").length < 10) {
        setError("Enter a valid 10-digit phone number");
        return;
      }

      const projectName = form.primary_project_name.trim() || form.property_interest.trim();
      const resolvedSource =
        form.source === "Other"
          ? form.source_other.trim() || "Other"
          : canonicalizeLeadSource(form.source);

      const payload = {
        ...form,
        name,
        phone,
        source: resolvedSource,
        primary_project_name: projectName,
        property_interest: form.property_interest.trim() || projectName,
        message: form.internal_note.trim() || null,
        owner_summary: form.internal_note.trim() || null,
        internal_note: form.internal_note.trim() || null,
      };

      const isEdit = mode === "edit" && form.lead_id;
      const res = await fetch("/api/dashboard/leads", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.message || "Could not save lead");
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  async function removeLead() {
    if (!initial.lead_id) return;
    if (!window.confirm(`Delete lead ${nameRef.current?.value || initial.lead_id}? This cannot be undone.`)) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/leads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: initial.lead_id }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.message || "Could not delete lead");
        return;
      }
      onDeleted?.();
      onSaved();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-t-[24px] border border-neutral-200 bg-[#f7f7f8] shadow-2xl dark:border-white/10 dark:bg-[#1c1c1e] sm:rounded-[24px]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-white/[0.08]">
          <p className="text-[15px] font-semibold text-[#111] dark:text-white">
            {mode === "add" ? "Add lead" : "Edit lead"}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/5 hover:text-[#111] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="max-h-[min(70vh,560px)] space-y-3 overflow-y-auto px-5 py-4">
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Name *
            </span>
            <input
              ref={nameRef}
              autoFocus
              defaultValue={initial.name}
              className={FIELD_INPUT}
              autoComplete="off"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Phone *
            </span>
            <input
              ref={phoneRef}
              type="tel"
              defaultValue={initial.phone}
              className={FIELD_INPUT}
              autoComplete="off"
            />
          </label>

          <div className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Project
            </span>
            <Select value={project || null} onValueChange={(v) => onProjectChange(String(v ?? ""))}>
              <SelectTrigger className={FIELD_INPUT}>
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent
                alignItemWithTrigger={false}
                className="z-[260] max-h-64 border border-neutral-200 bg-white text-[#111] dark:border-white/10 dark:bg-[#111] dark:text-white"
              >
                {projectLabels.map((label) => (
                  <SelectItem key={label} value={label}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Assigned to
            </span>
            <Select value={assignedTo || null} onValueChange={(v) => setAssignedTo(String(v ?? ""))}>
              <SelectTrigger className={FIELD_INPUT}>
                <SelectValue placeholder="Select salesperson" />
              </SelectTrigger>
              <SelectContent
                alignItemWithTrigger={false}
                className="z-[260] max-h-64 border border-neutral-200 bg-white text-[#111] dark:border-white/10 dark:bg-[#111] dark:text-white"
              >
                {salespersonOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Source
            </span>
            <Select value={source || "Manual"} onValueChange={(v) => setSource(String(v ?? "Manual"))}>
              <SelectTrigger className={FIELD_INPUT}>
                <SelectValue placeholder="Select source" />
              </SelectTrigger>
              <SelectContent
                alignItemWithTrigger={false}
                className="z-[260] border border-neutral-200 bg-white text-[#111] dark:border-white/10 dark:bg-[#111] dark:text-white"
              >
                {LEAD_SOURCE_OPTIONS.map((src) => (
                  <SelectItem key={src} value={src}>
                    {src}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {source === "Other" ? (
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                Other source
              </span>
              <input
                ref={sourceOtherRef}
                defaultValue={initialSourceOther}
                placeholder="Type source name"
                className={FIELD_INPUT}
                autoComplete="off"
              />
            </label>
          ) : null}

          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Budget
            </span>
            <input
              ref={budgetRef}
              defaultValue={initial.budget}
              className={FIELD_INPUT}
              autoComplete="off"
            />
          </label>

          <div className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Loan
            </span>
            <Select
              value={loanRequired || "Unknown"}
              onValueChange={(v) => setLoanRequired(String(v ?? "Unknown"))}
            >
              <SelectTrigger className={FIELD_INPUT}>
                <SelectValue placeholder="Loan required?" />
              </SelectTrigger>
              <SelectContent
                alignItemWithTrigger={false}
                className="z-[260] border border-neutral-200 bg-white text-[#111] dark:border-white/10 dark:bg-[#111] dark:text-white"
              >
                <SelectItem value="Yes">Yes</SelectItem>
                <SelectItem value="No">No</SelectItem>
                <SelectItem value="Unknown">Unknown</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Internal note
            </span>
            <textarea
              ref={noteRef}
              defaultValue={initial.internal_note || initial.message || ""}
              rows={3}
              placeholder="Private note for salesperson (not sent to customer)"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-[13px] text-[#111] shadow-sm outline-none placeholder:text-neutral-400 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white"
            />
          </label>

          {!showMore ? (
            <button
              type="button"
              onClick={() => setShowMore(true)}
              className="text-[12px] font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300"
            >
              More fields
            </button>
          ) : (
            <>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  Email
                </span>
                <input
                  ref={emailRef}
                  type="email"
                  defaultValue={initial.email}
                  className={FIELD_INPUT}
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  BHK
                </span>
                <input
                  ref={bhkRef}
                  defaultValue={initial.bhk_preference}
                  className={FIELD_INPUT}
                  autoComplete="off"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                  Location
                </span>
                <input
                  ref={locationRef}
                  defaultValue={initial.location_preference}
                  className={FIELD_INPUT}
                  autoComplete="off"
                />
              </label>
            </>
          )}

          {error ? <p className="text-[12px] text-red-600 dark:text-red-400">{error}</p> : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-neutral-200 px-5 py-3 dark:border-white/[0.08]">
          <div>
            {mode === "edit" && initial.lead_id ? (
              <button
                type="button"
                disabled={deleting || saving}
                onClick={() => void removeLead()}
                className="rounded-lg border border-red-300 px-3 py-2 text-[12px] font-medium text-red-700 disabled:opacity-50 dark:border-red-400/40 dark:text-red-300"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-[12px] text-neutral-700 dark:border-white/15 dark:text-[#ccc]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void save()}
              className="rounded-lg border border-violet-400/35 bg-violet-600 px-3 py-2 text-[12px] font-medium text-white disabled:opacity-50 dark:bg-violet-500/20 dark:text-violet-100"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
