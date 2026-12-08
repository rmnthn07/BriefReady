"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertCircle,
  Bell,
  ChevronLeft,
  Flag,
  Lock,
  Sparkles,
  X,
} from "lucide-react";
import Card from "@/components/ui/Card";
import BriefTab, {
  type RequirementCreateValues,
  type RequirementEditValues,
} from "@/components/workspace/BriefTab";
import QuestionsTab from "@/components/workspace/QuestionsTab";
import { ResponsesTab } from "@/components/workspace/ResponsesTab";
import { SendQuestionsModal } from "@/components/workspace/SendQuestionsModal";
import { UpdatedBriefTab } from "@/components/workspace/UpdatedBriefTab";
import { FinalBriefTab } from "@/components/workspace/FinalBriefTab";
import {
  findRanges,
  type HighlightInputItem,
} from "@/lib/highlight/findRanges";
import type {
  ProjectStatus,
  RequirementCategory,
  RequirementRow,
  WorkspaceProjectBundle,
} from "@/lib/db";
import { cn } from "@/lib/cn";
import { type WorkspaceTab } from "@/lib/workspace-tabs";
import { useWorkspaceSelection } from "@/components/workspace/useWorkspaceSelection";
import { getUnresolvedRequirements, stepUnresolvedRequirement } from "@/lib/workspace/briefLogic";

function formatPastedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function scrollNodesIntoCenter(
  container: HTMLElement | null,
  nodes: HTMLElement[],
  reducedMotion: boolean
) {
  if (!container) return;
  const visibleNodes = nodes.filter((node) => node.isConnected);
  if (visibleNodes.length === 0) {
    container.scrollTo({ top: 0, behavior: "auto" });
    return;
  }
  const containerRect = container.getBoundingClientRect();
  const rects = visibleNodes.map((node) => node.getBoundingClientRect());
  const top = Math.min(...rects.map((rect) => rect.top));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  const offset = (top + bottom) / 2 - (containerRect.top + container.clientHeight / 2);
  container.scrollTo({
    top: container.scrollTop + offset,
    behavior: reducedMotion ? "auto" : "smooth",
  });
}

type MobilePanel = "request" | "brief";

const TABS: Array<{ key: WorkspaceTab; label: string }> = [
  { key: "brief", label: "Brief" },
  { key: "questions", label: "Questions" },
  { key: "responses", label: "Responses" },
  { key: "updated", label: "Updated Brief" },
  { key: "final", label: "Final Brief" },
];

const STAGE_LABEL: Record<ProjectStatus, string> = {
  draft: "Draft",
  clarifying: "Clarifying",
  reconciling: "Reconciling",
  updated: "Updated",
  finalised: "Finalised",
};

export default function WorkspaceShell({
  bundle: initialBundle,
  initialTab,
  unreadNotificationsCount = 0,
  error = null,
}: {
  bundle: WorkspaceProjectBundle | null;
  initialTab: WorkspaceTab;
  unreadNotificationsCount?: number;
  error?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [bundle, setBundle] = useState<WorkspaceProjectBundle | null>(
    initialBundle
  );
  useEffect(() => {
    setBundle(initialBundle);
  }, [initialBundle]);
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("brief");
  const [analysing, setAnalysing] = useState(false);
  const [analyseError, setAnalyseError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { selectedId, selectedSource, selectionVersion, setSelected } = useWorkspaceSelection();
  const [askAboutId, setAskAboutId] = useState<string | null>(null);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [overlapPopoverIndex, setOverlapPopoverIndex] = useState<number | null>(null);
  const requestScrollRef = useRef<HTMLDivElement>(null);
  const briefScrollRef = useRef<HTMLDivElement>(null);
  const requestPhraseRefs = useRef(new Map<string, HTMLElement[]>());
  const briefRowRefs = useRef(new Map<string, HTMLDivElement>());
  const sheetTouchStartY = useRef<number | null>(null);

  function showToast(message: string) {
    setStatusToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusToast(null), 2400);
  }

  async function patchRequirement(
    requirementId: string,
    payload:
      | { flagged: boolean }
      | { action: "edit"; description: string; kind: RequirementEditValues["kind"]; clarificationNote: string }
      | { action: "reclassify"; category: RequirementCategory }
  ): Promise<RequirementRow> {
    const response = await fetch(`/api/requirements/${requirementId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({})) as { requirement?: RequirementRow; error?: string };
    if (!response.ok || !data.requirement) {
      throw new Error(data.error ?? "Unable to save this requirement. Try again.");
    }
    return data.requirement;
  }

  function storeRequirement(updated: RequirementRow) {
    setBundle((current) => current ? {
      ...current,
      requirements: current.requirements.map((item) => item.id === updated.id ? updated : item),
    } : current);
  }

  async function handleAnalyse() {
    if (!bundle || analysing) return;
    setAnalysing(true);
    setAnalyseError(null);
    setWarnings([]);

    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/analyse`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        requirements?: RequirementRow[];
        overview?: string;
        vague_terms?: string[];
        decisions?: string[];
        warnings?: string[];
        error?: string;
      };

      if (!res.ok || !data.requirements) {
        setAnalyseError(
          res.status === 504
            ? "The AI request timed out. Please try again."
            : data.error ?? "Unable to analyse request right now. Nothing was saved."
        );
        return;
      }

      setBundle((prev) =>
        prev
          ? {
              ...prev,
              project: {
                ...prev.project,
                overview: data.overview ?? prev.project.overview,
                vague_terms: data.vague_terms ?? prev.project.vague_terms,
                decisions: data.decisions ?? prev.project.decisions,
              },
              requirements: data.requirements!,
            }
          : prev
      );
      setWarnings(data.warnings ?? []);
      showToast("Analysis saved.");
    } catch {
      setAnalyseError("Network error during analysis. Nothing was saved.");
    } finally {
      setAnalysing(false);
    }
  }

  async function handleFlagChange(requirementId: string, flagged: boolean) {
    if (!bundle) return;
    const previous = bundle.requirements.find((r) => r.id === requirementId)?.flagged ?? false;
    setBundle((current) => current ? {
      ...current,
      requirements: current.requirements.map((r) => r.id === requirementId ? { ...r, flagged } : r),
    } : current);

    try {
      storeRequirement(await patchRequirement(requirementId, { flagged }));
      showToast(flagged ? "Requirement flagged." : "Flag removed.");
    } catch (error) {
      setBundle((current) => current ? {
        ...current,
        requirements: current.requirements.map((r) => r.id === requirementId ? { ...r, flagged: previous } : r),
      } : current);
      throw error;
    }
  }

  async function handleEditRequirement(requirementId: string, values: RequirementEditValues) {
    const updated = await patchRequirement(requirementId, { action: "edit", ...values });
    storeRequirement(updated);
    showToast("Requirement updated.");
  }

  async function handleReclassify(requirementId: string, category: RequirementCategory) {
    const updated = await patchRequirement(requirementId, { action: "reclassify", category });
    storeRequirement(updated);
    showToast(`Reclassified as ${category}.`);
  }

  async function handleAddRequirement(values: RequirementCreateValues) {
    if (!bundle) throw new Error("Project is no longer available.");
    const response = await fetch(`/api/projects/${bundle.project.id}/requirements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await response.json().catch(() => ({})) as { requirement?: RequirementRow; error?: string };
    if (!response.ok || !data.requirement) {
      throw new Error(data.error ?? "Unable to add this requirement. Try again.");
    }
    setBundle((current) => current ? {
      ...current,
      requirements: [...current.requirements, data.requirement!],
      requirementUsage: { ...current.requirementUsage, [data.requirement!.id]: false },
    } : current);
    showToast("Requirement added.");
  }

  async function handleDeleteRequirement(requirementId: string) {
    const response = await fetch(`/api/requirements/${requirementId}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({})) as { deleted?: boolean; error?: string };
    if (!response.ok || !data.deleted) {
      throw new Error(data.error ?? "Unable to delete this requirement. Try again.");
    }
    setBundle((current) => {
      if (!current) return current;
      const requirementUsage = { ...current.requirementUsage };
      delete requirementUsage[requirementId];
      return {
        ...current,
        requirements: current.requirements.filter((item) => item.id !== requirementId),
        requirementUsage,
      };
    });
    if (selectedId === requirementId) handleSelection(null, "keyboard");
    showToast("Requirement deleted.");
  }

  function handleSelection(id: string | null, source: Parameters<typeof setSelected>[1]) {
    const clearsCurrent = id !== null && id === selectedId && source === "card";
    setSelected(id, source);
    setOverlapPopoverIndex(null);
    if (id && !clearsCurrent && typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setMobilePanel("request");
    }
    if (clearsCurrent || id === null) setAskAboutId(null);
  }

  function registerBriefRow(id: string, node: HTMLDivElement | null) {
    if (node) briefRowRefs.current.set(id, node);
    else briefRowRefs.current.delete(id);
  }

  function registerRequestPhrase(id: string, node: HTMLElement | null) {
    const nodes = requestPhraseRefs.current.get(id) ?? [];
    if (node && !nodes.includes(node)) requestPhraseRefs.current.set(id, [...nodes, node]);
    else if (!node) requestPhraseRefs.current.set(id, nodes.filter((entry) => entry.isConnected));
  }

  const highlightResult = useMemo(() => {
    if (!bundle) return { segments: [], unmatchedIds: [] };
    const items: HighlightInputItem[] = [];
    for (const r of bundle.requirements) {
      if (
        r.scope_outcome === "active" &&
        (r.category === "confirmed" || r.category === "unclear") &&
        r.evidence_source === "original" &&
        r.evidence_quote
      ) {
        items.push({
          requirementId: r.id,
          quote: r.evidence_quote,
          category: r.category,
        });
      }
    }
    return findRanges(bundle.project.original_request, items);
  }, [bundle]);

  const selectedRequirement = bundle?.requirements.find((r) => r.id === selectedId) ?? null;
  const selectedQuoteMissing = Boolean(
    selectedRequirement &&
      (selectedRequirement.category === "missing" ||
        selectedRequirement.evidence_source !== "original" ||
        !selectedRequirement.evidence_quote ||
        highlightResult.unmatchedIds.includes(selectedRequirement.id))
  );

  useEffect(() => {
    if (!selectedId || !selectedRequirement || !selectedSource) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => {
      if (selectedSource === "source") {
        scrollNodesIntoCenter(briefScrollRef.current, [briefRowRefs.current.get(selectedId)].filter((node): node is HTMLDivElement => Boolean(node)), reducedMotion);
      } else if (selectedSource === "card" || selectedSource === "next" || selectedSource === "keyboard") {
        const phraseNodes = selectedQuoteMissing ? [] : requestPhraseRefs.current.get(selectedId) ?? [];
        scrollNodesIntoCenter(requestScrollRef.current, phraseNodes, reducedMotion);
      }
    });
  }, [selectedId, selectedQuoteMissing, selectedRequirement, selectedSource, selectionVersion]);

  useEffect(() => {
    function handleWorkspaceKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (selectedId || askAboutId || overlapPopoverIndex !== null) {
          event.preventDefault();
          handleSelection(null, "keyboard");
          setAskAboutId(null);
          setOverlapPopoverIndex(null);
        }
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable='true']")) return;
      if (!bundle) return;
      const activeUnresolved = getUnresolvedRequirements(bundle.requirements);
      const key = event.key.toLowerCase();
      if (key === "j" || key === "k") {
        const nextId = stepUnresolvedRequirement(activeUnresolved, selectedId, key === "j" ? 1 : -1);
        if (!nextId) return;
        event.preventDefault();
        handleSelection(nextId, "keyboard");
      } else if (event.key === "Enter" && selectedId) {
        event.preventDefault();
        setSelected(selectedId, "expand");
      } else if (key === "f" && selectedRequirement) {
        event.preventDefault();
        void handleFlagChange(selectedRequirement.id, !selectedRequirement.flagged).catch((error) => setWarnings([error instanceof Error ? error.message : "Unable to save flag."]));
      } else if (key === "a" && selectedRequirement) {
        event.preventDefault();
        setAskAboutId(selectedRequirement.id);
      }
    }
    window.addEventListener("keydown", handleWorkspaceKey);
    return () => window.removeEventListener("keydown", handleWorkspaceKey);
  }, [askAboutId, bundle, handleFlagChange, handleSelection, overlapPopoverIndex, selectedId, selectedRequirement, selectedSource, setSelected]);

  function handleTabChange(next: WorkspaceTab) {
    setTab(next);
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  }

  function handleAskAbout(requirementId: string) {
    setAskAboutId(requirementId);
    setMobilePanel("brief");
    handleTabChange("questions");
  }

  if (error || !bundle) {
    return (
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/projects"
            aria-label="Back to projects"
            className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-x-0.5"
          >
            <ChevronLeft size={18} />
          </Link>
          <span className="text-[14px] font-semibold text-ink">Projects</span>
        </div>
        <Card className="flex items-center justify-between p-6 text-[12px]">
          <span className="flex items-center gap-2 text-ink">
            <AlertCircle size={15} className="shrink-0 text-muted" />
            {error ?? "Unable to load project workspace."}
          </span>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium hover:bg-tray"
          >
            Retry
          </button>
        </Card>
      </div>
    );
  }

  const { project, client, requirements } = bundle;
  const selectedNotice = selectedRequirement
    ? selectedRequirement.category === "missing"
      ? `${selectedRequirement.req_key} · ${selectedRequirement.description}. Not mentioned in the request. Nothing is highlighted because there is no source text.`
      : selectedRequirement.evidence_source === "client_response"
        ? `${selectedRequirement.req_key} · ${selectedRequirement.description}. From client answer: “${selectedRequirement.evidence_quote ?? ""}”.`
        : selectedQuoteMissing
          ? `${selectedRequirement.req_key} · ${selectedRequirement.description}. Quote not found in the request.`
          : null
    : null;
  const briefTabContent = (
    <BriefTab
      project={project}
      requirements={requirements}
      requirementUsage={bundle.requirementUsage}
      selectedId={selectedId}
      selectedSource={selectedSource}
      selectionVersion={selectionVersion}
      onSelect={handleSelection}
      onFlagChange={handleFlagChange}
      onAskAbout={handleAskAbout}
      onRegisterRow={registerBriefRow}
      onEditRequirement={handleEditRequirement}
      onReclassify={handleReclassify}
      onAddRequirement={handleAddRequirement}
      onDeleteRequirement={handleDeleteRequirement}
    />
  );
  const clientLabel = client
    ? client.company
      ? `${client.name} · ${client.company}`
      : client.name
    : "Unassigned";

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {/* Header row */}
      <header className="flex shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/projects"
            aria-label="Back to projects"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-x-0.5"
          >
            <ChevronLeft size={18} />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate text-[11px] text-muted">
              <Link href="/projects" className="hover:text-ink">
                Projects
              </Link>
              <span>/</span>
              <span className="truncate">{clientLabel}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-[20px] font-semibold leading-tight tracking-tight text-ink md:text-[22px]">
                {project.name}
              </h1>
              <span className="hidden shrink-0 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-muted shadow-pill md:inline-flex">
                {STAGE_LABEL[project.status]}
              </span>
            </div>
          </div>
        </div>

        {/* Desktop right controls */}
        <div className="hidden shrink-0 items-center gap-2.5 md:flex">
          {(() => {
            const draftRound =
              bundle.questionRounds.find((r) => r.status === "draft") ?? null;
            const hasDraftQuestions = Boolean(draftRound && draftRound.questions.length > 0);
            const hasSentOrLink =
              bundle.portalLinkExists ||
              bundle.questionRounds.some((r) => r.status === "sent");
            const canOpen = hasDraftQuestions || hasSentOrLink;
            return (
              <button
                type="button"
                disabled={!canOpen}
                onClick={() => setSendModalOpen(true)}
                title={
                  hasDraftQuestions
                    ? "Send questions to client"
                    : hasSentOrLink
                      ? "View or rotate client portal link"
                      : "Add at least one question to the draft round"
                }
                className="rounded-full border border-line bg-white px-4 py-2.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:cursor-not-allowed disabled:opacity-55"
              >
                {hasDraftQuestions ? "Send questions" : "Client link"}
              </button>
            );
          })()}
          <Link
            href="/approvals"
            aria-label={
              unreadNotificationsCount > 0
                ? `Approvals and updates (${unreadNotificationsCount} unread)`
                : "Approvals and updates"
            }
            title="Approvals and updates"
            className="relative grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-y-0.5"
          >
            <Bell size={16} />
            {unreadNotificationsCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-ink px-1 text-[9px] font-semibold text-white">
                {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
              </span>
            ) : null}
          </Link>
        </div>
      </header>

      {/* Mobile two-segment switcher: Request | Brief */}
      <div className="shrink-0 md:hidden">
        <div className="relative grid grid-cols-2 rounded-full bg-white p-1 shadow-pill">
          {(
            [
              { key: "request", label: "Request" },
              { key: "brief", label: "Brief" },
            ] as const
          ).map((seg) => {
            const active = mobilePanel === seg.key;
            return (
              <button
                key={seg.key}
                type="button"
                onClick={() => setMobilePanel(seg.key)}
                className={cn(
                  "relative z-10 rounded-full py-2 text-[12px] font-semibold transition-colors",
                  active ? "text-white" : "text-muted"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="mobile-panel-seg"
                    className="absolute inset-0 -z-10 rounded-full bg-ink"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                {seg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-column split: left 40%, right 60%; each panel scrolls independently */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 md:grid-cols-[2fr_3fr]">
        {/* Left Panel: Original Request (40%) */}
        <Card
          className={cn(
            "flex min-h-0 flex-col overflow-hidden",
            mobilePanel === "request" ? "flex" : "hidden md:flex"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div className="flex items-center gap-2">
              <Lock size={14} className="text-muted" />
              <span className="text-[14px] font-semibold text-ink">
                Original request
              </span>
              <span className="rounded-full bg-tray px-2.5 py-0.5 text-[10px] font-medium text-muted">
                Read-only
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#86bd96]" />
                Confirmed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sand" />
                Unclear
              </span>
            </div>
          </div>

          <div ref={requestScrollRef} className="min-h-0 flex-1 overflow-y-auto p-5">
            {selectedNotice ? (
              <div className="mb-4 rounded-xl border border-dashed border-line bg-tray/60 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                {selectedNotice}
              </div>
            ) : null}
            <div className="rounded-2xl bg-tray/70 p-5 text-[15px] leading-[1.75] text-ink whitespace-pre-wrap">
              {highlightResult.segments.map((seg, idx) => {
                if (seg.requirementIds.length === 0) return <span key={idx}>{seg.text}</span>;
                const items = seg.requirementIds
                  .map((id) => bundle.requirements.find((item) => item.id === id))
                  .filter((item): item is RequirementRow => Boolean(item));
                const selectedSegment = Boolean(selectedId && !selectedQuoteMissing && seg.requirementIds.includes(selectedId));
                const dimmed = Boolean(selectedId && (selectedQuoteMissing || !selectedSegment));
                const background = seg.category === "unclear" ? "bg-sand/60" : "bg-[#dff0e4]";
                const label = items.length === 1
                  ? `Show ${items[0].req_key} ${items[0].description}`
                  : `Choose a requirement for ${seg.text.trim()}`;
                return (
                  <span
                    key={`${idx}-${selectionVersion}`}
                    ref={(node) => seg.requirementIds.forEach((id) => registerRequestPhrase(id, node))}
                    role="button"
                    tabIndex={0}
                    aria-label={label}
                    aria-haspopup={items.length > 1 ? "listbox" : undefined}
                    aria-expanded={items.length > 1 ? overlapPopoverIndex === idx : undefined}
                    data-req-ids={seg.requirementIds.join(",")}
                    onClick={() => {
                      if (items.length > 1) setOverlapPopoverIndex(overlapPopoverIndex === idx ? null : idx);
                      else handleSelection(items[0].id, "source");
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (items.length > 1) setOverlapPopoverIndex(idx);
                        else handleSelection(items[0].id, "source");
                      }
                    }}
                    className={cn(
                      "relative cursor-pointer rounded-[5px] px-1 py-0.5 text-ink transition-opacity duration-150",
                      background,
                      dimmed && "opacity-[0.35]",
                      selectedSegment && "outline outline-2 outline-offset-1 brief-selection-pulse"
                    )}
                    style={selectedSegment ? { outlineColor: selectedRequirement?.category === "unclear" ? "#c3a35c" : "#77a989" } : undefined}
                  >
                    {seg.text}
                    {items.length > 1 && overlapPopoverIndex === idx ? (
                      <span role="listbox" aria-label="Choose a requirement" className="absolute left-0 top-full z-30 mt-2 flex min-w-52 flex-col rounded-xl border border-line bg-white p-1.5 text-left shadow-card" onClick={(event) => event.stopPropagation()}>
                        {items.map((item) => (
                          <button key={item.id} type="button" role="option" aria-selected={selectedId === item.id} onClick={() => { setOverlapPopoverIndex(null); handleSelection(item.id, "source"); }} className="rounded-lg px-2.5 py-2 text-left text-[11px] hover:bg-tray">
                            <span className="mr-2 font-semibold text-muted">{item.req_key}</span>{item.description}
                          </button>
                        ))}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>

            <p className="mt-3 text-[11px] text-muted">
              Pasted {formatPastedDate(project.created_at)} ·{" "}
              {countWords(project.original_request)} words
            </p>

            {project.vague_terms.length > 0 ? (
              <div className="mt-5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Vague terms
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {project.vague_terms.map((term) => (
                    <span
                      key={term}
                      className="rounded-full bg-tray px-2.5 py-1 text-[11px] text-ink"
                    >
                      {term}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {project.decisions.length > 0 ? (
              <div className="mt-5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Open decisions
                </div>
                <p className="mt-1.5 text-[12px] text-muted">
                  {project.decisions.join(" · ")}
                </p>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Right Panel: Structured Brief & Tabs (60%) */}
        <Card
          className={cn(
            "flex min-h-0 flex-col overflow-hidden",
            mobilePanel === "brief" ? "flex" : "hidden md:flex"
          )}
        >
          <div className="shrink-0 border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-1 overflow-x-auto rounded-2xl bg-tray p-1">
              {TABS.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleTabChange(t.key)}
                    className={cn(
                      "relative z-10 shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-[12px] font-medium transition-colors",
                      active ? "text-ink" : "text-muted hover:text-ink"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="workspace-tab"
                        className="absolute inset-0 -z-10 rounded-xl bg-white shadow-pill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 34,
                        }}
                      />
                    ) : null}
                    {t.key === "questions" ? `${t.label}${bundle.questionRounds.find((round) => round.status === "draft")?.questions.length ? ` ${bundle.questionRounds.find((round) => round.status === "draft")!.questions.length}` : ""}` : t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div ref={briefScrollRef} className="min-h-0 flex-1 overflow-y-auto p-5">
            {tab === "brief" ? (
              analysing ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-2xl border border-line bg-tray/40 px-6 py-12 text-center">
                  <span className="grid h-10 w-10 animate-pulse place-items-center rounded-full bg-white text-ink shadow-pill">
                    <Sparkles size={18} />
                  </span>
                  <p className="mt-3 text-[13px] font-medium text-ink">
                    Analysing original request and verifying evidence quotes...
                  </p>
                </div>
              ) : analyseError ? (
                <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-tray/60 p-5 text-[12px] sm:flex-row sm:items-center">
                  <span className="flex items-center gap-2 text-ink">
                    <AlertCircle size={14} className="shrink-0 text-muted" />
                    {analyseError}
                  </span>
                  <button
                    type="button"
                    onClick={handleAnalyse}
                    className="shrink-0 rounded-xl bg-ink px-3.5 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                  >
                    Retry
                  </button>
                </div>
              ) : requirements.length === 0 ? (
                <div className="space-y-5">
                  {briefTabContent}
                  <div className="border-t border-line pt-4 text-center">
                    <p className="text-[12px] text-muted">No requirements extracted yet.</p>
                    <button type="button" onClick={handleAnalyse} className="mt-2 rounded-xl bg-ink px-3.5 py-2 text-[11px] font-semibold text-white transition-opacity hover:opacity-90">Analyse request</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {warnings.length > 0 ? (
                    <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-tray px-4 py-3 text-[12px] text-ink">
                      <span>{warnings.join(" ")}</span>
                      <button
                        type="button"
                        onClick={() => setWarnings([])}
                        aria-label="Dismiss notice"
                        className="shrink-0 text-muted hover:text-ink"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : null}
                  {briefTabContent}
                </div>
              )
            ) : tab === "questions" ? (
              <QuestionsTab
                projectId={project.id}
                originalRequest={project.original_request}
                requirements={requirements}
                rounds={bundle.questionRounds}
                askAboutId={askAboutId}
                onDismissAsk={() => setAskAboutId(null)}
                onRoundsChange={(questionRounds) => setBundle((current) => current ? { ...current, questionRounds } : current)}
                onRequirementFlagged={(id) => setBundle((current) => current ? { ...current, requirements: current.requirements.map((item) => item.id === id ? { ...item, flagged: true } : item) } : current)}
              />
            ) : tab === "responses" ? (
              <ResponsesTab
                projectId={bundle.project.id}
                rounds={bundle.questionRounds}
                responses={bundle.responses}
                requirements={bundle.requirements}
                proposals={bundle.proposals}
              />
            ) : tab === "updated" ? (
              <UpdatedBriefTab
                snapshots={bundle.snapshots}
                proposals={bundle.proposals}
              />
            ) : tab === "final" ? (
              <FinalBriefTab
                projectId={bundle.project.id}
                projectName={bundle.project.name}
                questionRounds={bundle.questionRounds}
                proposals={bundle.proposals}
                finalBriefs={bundle.finalBriefs}
                versionApprovals={bundle.versionApprovals}
                versionFeedback={bundle.versionFeedback}
                approvalLogs={bundle.approvalLogs}
              />
            ) : (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
                <p className="text-[13px] font-semibold text-ink">
                  {TABS.find((t) => t.key === tab)?.label}
                </p>
                <p className="mt-1 text-[12px] text-muted">
                  Nothing here yet.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {mobilePanel === "request" && selectedId && selectedRequirement ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Close requirement details" onClick={() => handleSelection(null, "keyboard")} className="absolute inset-0 bg-black/15" />
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedRequirement.req_key} details`}
            onTouchStart={(event) => { sheetTouchStartY.current = event.touches[0]?.clientY ?? null; }}
            onTouchEnd={(event) => {
              const start = sheetTouchStartY.current;
              const end = event.changedTouches[0]?.clientY;
              if (start !== null && end !== undefined && end - start > 70) handleSelection(null, "keyboard");
              sheetTouchStartY.current = null;
            }}
            className="absolute inset-x-0 bottom-0 max-h-[68vh] overflow-y-auto rounded-t-2xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 ring-1 ring-black/10"
          >
            <button type="button" onClick={() => handleSelection(null, "keyboard")} aria-label="Close requirement details" className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-muted/40" />
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-[11px] font-semibold text-muted">{selectedRequirement.req_key}</span>
              <h2 className="flex-1 text-[14px] font-semibold leading-snug text-ink">{selectedRequirement.description}</h2>
              {selectedRequirement.flagged ? <span className="shrink-0 rounded-full bg-[#f5eee2] px-2 py-0.5 text-[9px] font-semibold text-[#806237]">Flagged</span> : null}
              {selectedRequirement.edited_by_builder ? <span className="shrink-0 rounded-full bg-tray px-2 py-0.5 text-[9px] font-semibold text-muted">Edited</span> : null}
              <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-semibold", selectedRequirement.category === "confirmed" ? "bg-[#e4f0e7] text-[#37694b]" : selectedRequirement.category === "unclear" ? "bg-[#f3ecd9] text-[#796331]" : "bg-[#eeedea] text-[#65645f]")}>{selectedRequirement.category[0].toUpperCase() + selectedRequirement.category.slice(1)}</span>
            </div>
            <div className={cn("mt-4 border-l-2 py-0.5 pl-3 text-[11px] leading-relaxed", selectedRequirement.evidence_source === "client_response" ? "border-[#9abda4] text-ink" : selectedQuoteMissing ? "border-line text-muted" : "border-[#9abda4] text-ink")}>
              {selectedRequirement.category === "missing" ? "No source text. Not mentioned in the request." : selectedRequirement.evidence_source === "client_response" ? `From client answer: “${selectedRequirement.evidence_quote ?? ""}”` : selectedQuoteMissing ? `Evidence: “${selectedRequirement.evidence_quote ?? ""}” · not found in the request.` : `Evidence: “${selectedRequirement.evidence_quote ?? ""}”`}
            </div>
            {selectedRequirement.clarification_note ? <p className="mt-3 text-[11px] leading-relaxed text-ink">{selectedRequirement.clarification_note}</p> : null}
            <div className="mt-3 flex flex-wrap gap-1.5"><span className="rounded-full bg-tray px-2 py-1 text-[9px] text-muted">{selectedRequirement.evidence_source === "builder" ? "Added by you" : selectedRequirement.evidence_source === "client_response" ? "From client answer" : selectedRequirement.category === "missing" ? "AI analysis" : "From request"}</span><span className="rounded-full bg-tray px-2 py-1 text-[9px] text-muted">{selectedRequirement.kind}</span></div>
            <div className="mt-4 flex gap-2 border-t border-line pt-3">
              <button type="button" onClick={() => void handleFlagChange(selectedRequirement.id, !selectedRequirement.flagged).catch((error) => setWarnings([error instanceof Error ? error.message : "Unable to save flag."]))} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-medium text-ink"><Flag size={13} />{selectedRequirement.flagged ? "Unflag" : "Flag"}</button>
              <button type="button" onClick={() => handleAskAbout(selectedRequirement.id)} className="rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-white">Ask about this</button>
            </div>
          </section>
        </div>
      ) : null}

      <SendQuestionsModal
        open={sendModalOpen}
        projectId={bundle.project.id}
        clientName={client?.name ?? null}
        round={
          (() => {
            const draft = bundle.questionRounds.find((r) => r.status === "draft");
            return draft && draft.questions.length > 0 ? draft : null;
          })()
        }
        latestSentRoundNo={
          [...bundle.questionRounds]
            .filter((r) => r.status === "sent")
            .sort((a, b) => b.round_no - a.round_no)[0]?.round_no ?? null
        }
        onPortalLinkCreated={() => {
          setBundle((prev) => (prev ? { ...prev, portalLinkExists: true } : prev));
        }}
        onRoundSent={(updatedRound) => {
          setBundle((prev) =>
            prev
              ? {
                  ...prev,
                  portalLinkExists: true,
                  project: { ...prev.project, status: "clarifying" },
                  questionRounds: prev.questionRounds.map((r) =>
                    r.id === updatedRound.id ? { ...r, ...updatedRound } : r
                  ),
                }
              : prev
          );
          showToast(`Round ${updatedRound.round_no} sent to client`);
        }}
        onClose={() => setSendModalOpen(false)}
      />

      {statusToast ? (
        <div role="status" aria-live="polite" className="fixed bottom-20 right-4 z-[70] rounded-lg border border-line bg-white px-3.5 py-2.5 text-[11px] font-medium text-ink shadow-[0_6px_22px_-14px_rgba(20,20,20,0.32)] md:bottom-5">
          {statusToast}
        </div>
      ) : null}
    </div>
  );
}
