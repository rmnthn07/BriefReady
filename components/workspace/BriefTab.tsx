"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Flag, MoreHorizontal, Trash2 } from "lucide-react";
import type { ProjectRow, RequirementCategory, RequirementKind, RequirementRow } from "@/lib/db";
import { findRanges } from "@/lib/highlight/findRanges";
import { cn } from "@/lib/cn";
import { getUnresolvedRequirements, stepUnresolvedRequirement } from "@/lib/workspace/briefLogic";
import type { WorkspaceSelectionSource } from "@/components/workspace/useWorkspaceSelection";

const CATEGORIES = ["confirmed", "unclear", "missing"] as const;
type Category = (typeof CATEGORIES)[number];

const LABEL: Record<Category, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const DOT: Record<Category, string> = { confirmed: "bg-[#77a989]", unclear: "bg-[#c3a35c]", missing: "bg-[#aaa9a3]" };
const CHIP: Record<Category, string> = { confirmed: "bg-[#e4f0e7] text-[#37694b]", unclear: "bg-[#f3ecd9] text-[#796331]", missing: "bg-[#eeedea] text-[#65645f]" };
const KINDS: Array<{ value: RequirementKind; label: string }> = [
  { value: "feature", label: "Feature" },
  { value: "deliverable", label: "Deliverable" },
  { value: "constraint", label: "Constraint" },
  { value: "deadline", label: "Deadline" },
  { value: "responsibility", label: "Responsibility" },
  { value: "decision", label: "Decision" },
];

export interface RequirementEditValues {
  description: string;
  kind: RequirementKind;
  clarificationNote: string;
}

export interface RequirementCreateValues {
  description: string;
  kind: RequirementKind;
  category: RequirementCategory;
}

type PendingConfirmation =
  | { type: "remove-evidence"; id: string }
  | { type: "delete"; id: string }
  | null;

function provenance(item: RequirementRow): string {
  if (item.evidence_source === "builder") return "Added by you";
  if (item.evidence_source === "client_response") return "From client answer";
  if (item.category === "missing") return "AI analysis";
  return "From request";
}

function kindLabel(kind: RequirementKind): string {
  return KINDS.find((entry) => entry.value === kind)?.label ?? kind;
}

function StatusChip({ category }: { category: RequirementCategory }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold", CHIP[category])}>
      {LABEL[category]}
    </span>
  );
}

const fieldClass = "w-full rounded-lg border border-line bg-white px-3 py-2 text-[11px] text-ink outline-none transition focus:border-ink/40 focus:ring-2 focus:ring-ink/10";
const fieldLabelClass = "mb-1 block text-[10px] font-medium text-muted";

export default function BriefTab({
  project,
  requirements,
  requirementUsage,
  selectedId,
  selectedSource,
  selectionVersion,
  onSelect,
  onFlagChange,
  onAskAbout,
  onRegisterRow,
  onEditRequirement,
  onReclassify,
  onAddRequirement,
  onDeleteRequirement,
}: {
  project: ProjectRow;
  requirements: RequirementRow[];
  requirementUsage: Record<string, boolean>;
  selectedId: string | null;
  selectedSource: WorkspaceSelectionSource | null;
  selectionVersion: number;
  onSelect: (id: string | null, source: WorkspaceSelectionSource) => void;
  onFlagChange: (id: string, flagged: boolean) => Promise<void>;
  onAskAbout: (id: string) => void;
  onRegisterRow: (id: string, node: HTMLDivElement | null) => void;
  onEditRequirement: (id: string, values: RequirementEditValues) => Promise<void>;
  onReclassify: (id: string, category: RequirementCategory) => Promise<void>;
  onAddRequirement: (values: RequirementCreateValues) => Promise<void>;
  onDeleteRequirement: (id: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState<Category | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [outOfScopeOpen, setOutOfScopeOpen] = useState(false);
  const [flagErrors, setFlagErrors] = useState<Record<string, string>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [busyRequirementId, setBusyRequirementId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<(RequirementEditValues & { id: string }) | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");
  const [addDraft, setAddDraft] = useState<RequirementCreateValues>({
    description: "",
    kind: "feature",
    category: "unclear",
  });

  const active = useMemo(() => requirements.filter((r) => r.scope_outcome === "active"), [requirements]);
  const outOfScope = requirements.filter((r) => r.scope_outcome !== "active");
  const counts = useMemo(
    () => Object.fromEntries(CATEGORIES.map((category) => [category, active.filter((r) => r.category === category).length])) as Record<Category, number>,
    [active]
  );
  const unresolved = counts.unclear + counts.missing;
  const unresolvedItems = getUnresolvedRequirements(active);
  const selectedUnresolvedIndex = unresolvedItems.findIndex((r) => r.id === selectedId);
  const unmatchedIds = useMemo(() => {
    const sourceQuotes = active.filter((r) => r.evidence_source === "original" && r.category !== "missing" && r.evidence_quote);
    const unmatched = findRanges(
      project.original_request,
      sourceQuotes.map((r) => ({ requirementId: r.id, quote: r.evidence_quote!, category: r.category as "confirmed" | "unclear" }))
    ).unmatchedIds;
    const nonRequestQuotes = active
      .filter((r) => r.category !== "missing" && r.evidence_quote && r.evidence_source !== "original")
      .map((r) => r.id);
    return new Set([...unmatched, ...nonRequestQuotes]);
  }, [active, project.original_request]);

  useEffect(() => {
    if (selectedId === null) setExpandedId(null);
    else if (selectedSource === "source" || selectedSource === "expand") {
      setFilter(null);
      setExpandedId(selectedId);
    } else if (selectedSource === "next" || selectedSource === "keyboard") {
      setExpandedId(null);
    }
  }, [selectedId, selectedSource]);

  function nextUnresolved(direction: 1 | -1) {
    const nextId = stepUnresolvedRequirement(unresolvedItems, selectedId, direction);
    if (!nextId) return;
    setFilter(null);
    setExpandedId(null);
    onSelect(nextId, "next");
  }

  async function toggleFlag(item: RequirementRow) {
    const next = !item.flagged;
    setFlagErrors((current) => ({ ...current, [item.id]: "" }));
    try {
      await onFlagChange(item.id, next);
    } catch (error) {
      setFlagErrors((current) => ({ ...current, [item.id]: error instanceof Error ? error.message : "Unable to save flag. Try again." }));
    }
  }

  function startEdit(item: RequirementRow) {
    setActionErrors((current) => ({ ...current, [item.id]: "" }));
    setEditDraft({
      id: item.id,
      description: item.description,
      kind: item.kind,
      clarificationNote: item.clarification_note ?? "",
    });
    setPendingConfirmation(null);
    setMenuOpenId(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editDraft) return;
    setBusyRequirementId(editDraft.id);
    setActionErrors((current) => ({ ...current, [editDraft.id]: "" }));
    try {
      await onEditRequirement(editDraft.id, {
        description: editDraft.description.trim(),
        kind: editDraft.kind,
        clarificationNote: editDraft.clarificationNote,
      });
      setEditDraft(null);
    } catch (error) {
      setActionErrors((current) => ({ ...current, [editDraft.id]: error instanceof Error ? error.message : "Unable to save changes. Try again." }));
    } finally {
      setBusyRequirementId(null);
    }
  }

  async function applyReclassification(item: RequirementRow, category: RequirementCategory) {
    setBusyRequirementId(item.id);
    setActionErrors((current) => ({ ...current, [item.id]: "" }));
    try {
      await onReclassify(item.id, category);
      setPendingConfirmation(null);
      setMenuOpenId(null);
    } catch (error) {
      setActionErrors((current) => ({ ...current, [item.id]: error instanceof Error ? error.message : "Unable to reclassify. Try again." }));
    } finally {
      setBusyRequirementId(null);
    }
  }

  async function deleteItem(item: RequirementRow) {
    setBusyRequirementId(item.id);
    setActionErrors((current) => ({ ...current, [item.id]: "" }));
    try {
      await onDeleteRequirement(item.id);
      setPendingConfirmation(null);
      setMenuOpenId(null);
    } catch (error) {
      setActionErrors((current) => ({ ...current, [item.id]: error instanceof Error ? error.message : "Unable to delete. Try again." }));
    } finally {
      setBusyRequirementId(null);
    }
  }

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddBusy(true);
    setAddError("");
    try {
      await onAddRequirement({ ...addDraft, description: addDraft.description.trim() });
      setAddDraft({ description: "", kind: "feature", category: "unclear" });
      setAddOpen(false);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : "Unable to add requirement. Try again.");
    } finally {
      setAddBusy(false);
    }
  }

  return (
    <div className="space-y-5 pb-16 md:pb-2">
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" aria-label="Filter requirements">
          {CATEGORIES.map((category) => {
            const selected = filter === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(selected ? null : category)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30",
                  selected ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-tray"
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", selected ? "bg-white" : DOT[category])} />
                <span className="font-semibold tabular-nums">{counts[category]}</span>
                <span>{LABEL[category]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 sm:justify-end">
          <span className="text-[11px] tabular-nums text-muted">
            {selectedUnresolvedIndex < 0 ? 0 : selectedUnresolvedIndex + 1} of {unresolved} unresolved
          </span>
          <button
            type="button"
            onClick={() => nextUnresolved(1)}
            disabled={unresolved === 0}
            className="hidden whitespace-nowrap text-[11px] font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink disabled:cursor-default disabled:text-muted disabled:no-underline md:inline"
          >
            Next unresolved <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <section aria-label="Overview">
        <h2 className="mb-2 text-[12px] font-semibold text-ink">Overview</h2>
        <div className="rounded-xl bg-tray/80 px-4 py-3 text-[12px] leading-relaxed text-ink shadow-[inset_0_1px_2px_rgba(20,20,20,0.05)]">
          {project.overview?.trim() || <span className="text-muted">To be confirmed</span>}
        </div>
      </section>

      <div className="space-y-5">
        {CATEGORIES.map((category) => {
          const items = active.filter((r) => r.category === category && (!filter || filter === category));
          if (items.length === 0) return null;
          return (
            <section key={category} aria-label={LABEL[category]}>
              <div className="mb-2.5 flex items-center gap-2 text-[12px] font-semibold text-ink">
                <span className={cn("h-2 w-2 rounded-full", DOT[category])} />
                <span>{LABEL[category]}</span>
                <span className="text-[11px] font-medium tabular-nums text-muted">{items.length}</span>
              </div>
              <div className="divide-y divide-line/80">
                {items.map((item) => {
                  const expanded = expandedId === item.id;
                  const selected = selectedId === item.id;
                  const unmatched = unmatchedIds.has(item.id);
                  const referenced = requirementUsage[item.id] ?? false;
                  const pending = pendingConfirmation?.id === item.id ? pendingConfirmation : null;
                  const editing = editDraft?.id === item.id;
                  const busy = busyRequirementId === item.id;
                  return (
                    <div
                      key={item.id}
                      ref={(node) => onRegisterRow(item.id, node)}
                      className={cn("transition-opacity duration-150", selectedId && !selected ? "opacity-[0.35]" : "opacity-100")}
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-current={selected ? "true" : undefined}
                        onClick={() => {
                          onSelect(item.id, "card");
                          setExpandedId(selected ? null : item.id);
                          setMenuOpenId(null);
                          setPendingConfirmation(null);
                          if (editDraft?.id !== item.id) setEditDraft(null);
                        }}
                        className="group flex w-full items-center gap-3 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/25"
                      >
                        <span className="w-9 shrink-0 text-[10px] font-medium text-muted">{item.req_key}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-[12px] leading-snug text-ink">
                            <span className="truncate">{item.description}</span>
                            {item.flagged ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#b7833a]" title="Flagged" /> : null}
                          </span>
                          <span className="mt-1 block text-[10px] text-muted">{provenance(item)}</span>
                        </span>
                        <StatusChip category={item.category} />
                        {expanded ? <ChevronDown size={15} className="shrink-0 text-muted" /> : <ChevronRight size={15} className="shrink-0 text-muted" />}
                      </button>

                      {expanded ? (
                        <div className="mb-3 rounded-xl bg-white px-4 py-4 shadow-[0_4px_18px_-10px_rgba(20,20,20,0.22)] ring-1 ring-black/[0.04]">
                          <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                            <span className="mt-0.5 text-[10px] font-semibold text-muted">{item.req_key}</span>
                            <p className="min-w-[150px] flex-1 text-[12px] font-semibold leading-relaxed text-ink">{item.description}</p>
                            {item.flagged ? <span className="rounded-full bg-[#f5eee2] px-2 py-0.5 text-[9px] font-semibold text-[#806237]">Flagged</span> : null}
                            {item.edited_by_builder ? <span className="rounded-full bg-tray px-2 py-0.5 text-[9px] font-semibold text-muted">Edited</span> : null}
                            <StatusChip category={item.category} />
                          </div>

                          {editing ? (
                            <form className="mt-4 space-y-3 border-t border-line pt-3" onSubmit={saveEdit}>
                              <label className="block">
                                <span className={fieldLabelClass}>Description</span>
                                <input
                                  required
                                  maxLength={240}
                                  value={editDraft.description}
                                  onChange={(event) => setEditDraft((draft) => draft ? { ...draft, description: event.target.value } : draft)}
                                  className={fieldClass}
                                />
                              </label>
                              <label className="block">
                                <span className={fieldLabelClass}>Kind</span>
                                <select value={editDraft.kind} onChange={(event) => setEditDraft((draft) => draft ? { ...draft, kind: event.target.value as RequirementKind } : draft)} className={fieldClass}>
                                  {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
                                </select>
                              </label>
                              <label className="block">
                                <span className={fieldLabelClass}>Clarification note</span>
                                <textarea
                                  maxLength={2000}
                                  rows={2}
                                  value={editDraft.clarificationNote}
                                  onChange={(event) => setEditDraft((draft) => draft ? { ...draft, clarificationNote: event.target.value } : draft)}
                                  className={fieldClass}
                                />
                              </label>
                              {actionErrors[item.id] ? <p role="alert" className="flex items-center gap-1.5 text-[10px] text-ink"><AlertCircle size={12} className="shrink-0 text-muted" />{actionErrors[item.id]}</p> : null}
                              <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setEditDraft(null)} disabled={busy} className="rounded-lg px-2.5 py-1.5 text-[10px] font-medium text-muted hover:bg-tray disabled:opacity-50">Cancel</button>
                                <button type="submit" disabled={busy || !editDraft.description.trim()} className="rounded-lg bg-ink px-3 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save changes"}</button>
                              </div>
                            </form>
                          ) : (
                            <>
                              {item.category === "missing" ? (
                                <div className="mt-3 border-l-2 border-line py-0.5 pl-3 text-[11px] text-muted">No source text. Not mentioned in the request.</div>
                              ) : item.evidence_source === "client_response" && item.evidence_quote ? (
                                <div className="mt-3 border-l-2 border-[#9abda4] py-0.5 pl-3 text-[11px] leading-relaxed text-ink">
                                  From client answer: “{item.evidence_quote}”
                                </div>
                              ) : item.evidence_quote ? (
                                <div className={cn("mt-3 border-l-2 py-0.5 pl-3 text-[11px] leading-relaxed", unmatched ? "border-line text-muted" : "border-[#9abda4] text-ink")}>
                                  Evidence: “{item.evidence_quote}”{unmatched ? <span className="text-muted"> · not found in the request.</span> : null}
                                </div>
                              ) : (
                                <div className="mt-3 border-l-2 border-line py-0.5 pl-3 text-[11px] text-muted">No source text. Not mentioned in the request.</div>
                              )}
                              {item.clarification_note ? <p className="mt-3 text-[11px] leading-relaxed text-ink">{item.clarification_note}</p> : null}
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                <span className="rounded-full bg-tray px-2 py-1 text-[9px] text-muted">{provenance(item)}</span>
                                <span className="rounded-full bg-tray px-2 py-1 text-[9px] text-muted">{kindLabel(item.kind)}</span>
                              </div>
                              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                                <button type="button" onClick={() => void toggleFlag(item)} aria-label={item.flagged ? "Unflag requirement" : "Flag requirement"} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[10px] font-medium text-ink transition-colors hover:bg-tray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25">
                                  <Flag size={12} />{item.flagged ? "Unflag" : "Flag"}
                                </button>
                                <button type="button" onClick={() => onAskAbout(item.id)} className="rounded-lg bg-ink px-3 py-1.5 text-[10px] font-semibold text-white">Ask about this</button>
                                <button type="button" onClick={() => startEdit(item)} className="rounded-lg px-2 py-1.5 text-[10px] font-medium text-muted hover:bg-tray hover:text-ink">Edit</button>
                                <div className="relative ml-auto">
                                  <button type="button" aria-label={`More actions for ${item.req_key}`} aria-haspopup="menu" aria-expanded={menuOpenId === item.id} onClick={() => setMenuOpenId((current) => current === item.id ? null : item.id)} className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-tray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25">
                                    <MoreHorizontal size={16} />
                                  </button>
                                  {menuOpenId === item.id ? (
                                    <div role="menu" aria-label={`${item.req_key} actions`} className="absolute right-0 top-8 z-20 min-w-36 rounded-lg border border-line bg-white p-1 shadow-[0_8px_24px_-14px_rgba(20,20,20,0.25)]">
                                      <div className="px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-wide text-muted">Reclassify</div>
                                      {CATEGORIES.map((nextCategory) => (
                                        <button
                                          key={nextCategory}
                                          type="button"
                                          role="menuitem"
                                          disabled={busy || item.category === nextCategory}
                                          onClick={() => {
                                            setMenuOpenId(null);
                                            if (nextCategory === "missing") setPendingConfirmation({ type: "remove-evidence", id: item.id });
                                            else void applyReclassification(item, nextCategory);
                                          }}
                                          className="w-full rounded px-2.5 py-1.5 text-left text-[10px] text-ink hover:bg-tray disabled:cursor-default disabled:text-muted disabled:opacity-50"
                                        >
                                          {LABEL[nextCategory]}
                                        </button>
                                      ))}
                                      <div className="my-1 border-t border-line" />
                                      <span title={referenced ? "Used by a question or change. Edit or reclassify instead." : undefined}>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          disabled={referenced || busy}
                                          onClick={() => {
                                            setMenuOpenId(null);
                                            setPendingConfirmation({ type: "delete", id: item.id });
                                          }}
                                          className="flex w-full items-center gap-1.5 rounded px-2.5 py-1.5 text-left text-[10px] text-ink hover:bg-tray disabled:cursor-not-allowed disabled:text-muted disabled:opacity-55"
                                        >
                                          <Trash2 size={11} className="shrink-0 text-muted" />
                                          Delete
                                        </button>
                                      </span>
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                              {flagErrors[item.id] ? <p role="alert" className="mt-2 flex items-center gap-1.5 text-[10px] text-ink"><AlertCircle size={12} className="shrink-0 text-muted" />{flagErrors[item.id]}</p> : null}
                              {actionErrors[item.id] ? <p role="alert" className="mt-2 flex items-center gap-1.5 text-[10px] text-ink"><AlertCircle size={12} className="shrink-0 text-muted" />{actionErrors[item.id]}</p> : null}
                              {pending ? (
                                <div role="alertdialog" aria-label={pending.type === "delete" ? "Confirm deletion" : "Confirm reclassification"} className="mt-3 rounded-lg border border-line bg-tray/70 px-3 py-3">
                                  <p className="text-[11px] font-medium text-ink">
                                    {pending.type === "remove-evidence" ? "This removes the evidence quote." : `Delete ${item.req_key} permanently? This cannot be undone.`}
                                  </p>
                                  {pending.type === "remove-evidence" && actionErrors[item.id] ? <p role="alert" className="mt-2 flex items-center gap-1.5 text-[10px] text-ink"><AlertCircle size={12} className="shrink-0 text-muted" />{actionErrors[item.id]}</p> : null}
                                  <div className="mt-2 flex justify-end gap-2">
                                    <button type="button" disabled={busy} onClick={() => { setPendingConfirmation(null); setActionErrors((current) => ({ ...current, [item.id]: "" })); }} className="rounded-lg px-2.5 py-1.5 text-[10px] font-medium text-muted hover:bg-white disabled:opacity-50">Cancel</button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => pending.type === "remove-evidence" ? void applyReclassification(item, "missing") : void deleteItem(item)}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50"
                                    >
                                      {pending.type === "delete" ? <Trash2 size={11} /> : null}
                                      {busy ? "Saving…" : pending.type === "remove-evidence" ? "Remove quote and mark Missing" : "Delete requirement"}
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {filter && counts[filter] === 0 ? <p className="py-5 text-center text-[11px] text-muted">No {LABEL[filter].toLowerCase()} requirements.</p> : null}
      </div>

      {addOpen ? (
        <form onSubmit={addItem} className="rounded-xl border border-line bg-white p-4">
          <h3 className="text-[12px] font-semibold text-ink">Add requirement</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className={fieldLabelClass}>Description</span>
              <input required maxLength={240} value={addDraft.description} onChange={(event) => setAddDraft((draft) => ({ ...draft, description: event.target.value }))} className={fieldClass} />
            </label>
            <label>
              <span className={fieldLabelClass}>Kind</span>
              <select value={addDraft.kind} onChange={(event) => setAddDraft((draft) => ({ ...draft, kind: event.target.value as RequirementKind }))} className={fieldClass}>
                {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
              </select>
            </label>
            <label>
              <span className={fieldLabelClass}>Category</span>
              <select value={addDraft.category} onChange={(event) => setAddDraft((draft) => ({ ...draft, category: event.target.value as RequirementCategory }))} className={fieldClass}>
                {CATEGORIES.map((category) => <option key={category} value={category}>{LABEL[category]}</option>)}
              </select>
            </label>
          </div>
          {addError ? <p role="alert" className="mt-3 flex items-center gap-1.5 text-[10px] text-ink"><AlertCircle size={12} className="shrink-0 text-muted" />{addError}</p> : null}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" disabled={addBusy} onClick={() => { setAddOpen(false); setAddError(""); }} className="rounded-lg px-2.5 py-1.5 text-[10px] font-medium text-muted hover:bg-tray disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={addBusy || !addDraft.description.trim()} className="rounded-lg bg-ink px-3 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{addBusy ? "Adding…" : "Add requirement"}</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAddOpen(true)} className="rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-tray hover:text-ink">+ Add requirement</button>
      )}

      {outOfScope.length > 0 ? (
        <section className="border-t border-line pt-3">
          <button type="button" aria-expanded={outOfScopeOpen} onClick={() => setOutOfScopeOpen((open) => !open)} className="flex w-full items-center gap-2 py-1 text-left text-[11px] font-medium text-muted hover:text-ink">
            {outOfScopeOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span>Out of scope ({outOfScope.length})</span>
          </button>
          {outOfScopeOpen ? (
            <div className="mt-2 divide-y divide-line/60">
              {outOfScope.map((item) => (
                <div key={item.id} className="flex gap-3 py-2 text-[11px] text-muted">
                  <span className="w-9 shrink-0">{item.req_key}</span>
                  <span className="min-w-0 flex-1">{item.description}</span>
                  <span className="shrink-0">{item.scope_outcome === "not_required" ? "Not required" : "Removed by client"}</span>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <button type="button" onClick={() => nextUnresolved(1)} disabled={unresolved === 0} className="fixed bottom-3 left-3 right-3 z-30 rounded-xl bg-ink px-4 py-3 text-[12px] font-semibold text-white disabled:cursor-default disabled:bg-muted md:hidden">
        Next unresolved ({selectedUnresolvedIndex < 0 ? 0 : selectedUnresolvedIndex + 1} of {unresolved})
      </button>
    </div>
  );
}
