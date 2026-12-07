"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  Bell,
  ChevronLeft,
  Lock,
  Search,
  Sparkles,
} from "lucide-react";
import Card from "@/components/ui/Card";
import {
  findRanges,
  type HighlightInputItem,
} from "@/lib/highlight/findRanges";
import type { ProjectStatus, WorkspaceProjectBundle } from "@/lib/db";
import { cn } from "@/lib/cn";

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

export type WorkspaceTab =
  | "brief"
  | "questions"
  | "responses"
  | "updated"
  | "final";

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

export function normalizeWorkspaceTab(raw?: string): WorkspaceTab {
  switch (raw) {
    case "questions":
    case "responses":
    case "updated":
    case "final":
      return raw;
    case "brief":
    default:
      return "brief";
  }
}

export default function WorkspaceShell({
  bundle,
  initialTab,
  error = null,
}: {
  bundle: WorkspaceProjectBundle | null;
  initialTab: WorkspaceTab;
  error?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("brief");

  const highlightResult = useMemo(() => {
    if (!bundle) return { segments: [], unmatchedIds: [] };
    const items: HighlightInputItem[] = [];
    for (const r of bundle.requirements) {
      if (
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

  function handleTabChange(next: WorkspaceTab) {
    setTab(next);
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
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
          <span className="text-[#b4503e]">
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
          <button
            type="button"
            disabled
            title="Available in Questions flow"
            className="rounded-full border border-line bg-white px-4 py-2.5 text-[12px] font-medium text-ink shadow-pill disabled:cursor-not-allowed disabled:opacity-55"
          >
            Send questions
          </button>
          <Link
            href="/projects"
            aria-label="Search projects"
            title="Search projects"
            className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-y-0.5"
          >
            <Search size={16} />
          </Link>
          <Link
            href="/approvals"
            aria-label="Approvals and updates"
            title="Approvals and updates"
            className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-y-0.5"
          >
            <Bell size={16} />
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

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <div className="rounded-2xl bg-tray/70 p-5 text-[15px] leading-[1.75] text-ink whitespace-pre-wrap">
              {highlightResult.segments.map((seg, idx) => {
                if (seg.category === "confirmed") {
                  return (
                    <span
                      key={idx}
                      data-req-ids={seg.requirementIds.join(",")}
                      className="rounded-[5px] bg-[#dff0e4] px-1 py-0.5 text-ink"
                    >
                      {seg.text}
                    </span>
                  );
                }
                if (seg.category === "unclear") {
                  return (
                    <span
                      key={idx}
                      data-req-ids={seg.requirementIds.join(",")}
                      className="rounded-[5px] bg-sand/60 px-1 py-0.5 text-ink"
                    >
                      {seg.text}
                    </span>
                  );
                }
                return <span key={idx}>{seg.text}</span>;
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
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {tab === "brief" ? (
              requirements.length === 0 ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-muted shadow-pill">
                    <Sparkles size={18} />
                  </span>
                  <p className="mt-3 text-[14px] font-semibold text-ink">
                    No requirements extracted yet
                  </p>
                  <p className="mt-1 max-w-sm text-[12px] text-muted">
                    Run AI analysis on the original request to extract
                    Confirmed, Unclear, and Missing requirements.
                  </p>
                  <button
                    type="button"
                    disabled
                    title="Wired in Part 3"
                    className="mt-4 rounded-2xl bg-ink px-4 py-2.5 text-[12px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    Analyse request
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-line bg-tray/40 p-5 text-[12px] text-muted">
                  {requirements.length} requirements loaded (sorted by key).
                  Requirement cards will be added in Part 3.
                </div>
              )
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
    </div>
  );
}
