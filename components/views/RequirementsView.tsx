"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { Download, FileCheck2, FolderKanban, ListFilter } from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import { useRevealed } from "@/lib/RevealContext";
import type {
  BuilderDashboardProjectRow,
  BuilderRequirementItem,
  EvidenceSource,
  RequirementKind,
} from "@/lib/db";
import { cn } from "@/lib/cn";

type FilterChip =
  | "all"
  | "confirmed"
  | "unclear"
  | "missing"
  | "new_scope"
  | "not_required";

const SOURCE_LABELS: Record<EvidenceSource, string> = {
  original: "Original",
  client_response: "Client response",
  builder: "Builder",
};

const KIND_OPTIONS: Array<{ value: "all" | RequirementKind; label: string }> = [
  { value: "all", label: "Every type" },
  { value: "feature", label: "Feature" },
  { value: "deliverable", label: "Deliverable" },
  { value: "constraint", label: "Constraint" },
  { value: "deadline", label: "Deadline" },
  { value: "responsibility", label: "Responsibility" },
  { value: "decision", label: "Decision" },
];

function formatDate(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusBadge(r: BuilderRequirementItem): {
  label: string;
  className: string;
} {
  if (r.scope_outcome === "not_required") {
    return { label: "Not required", className: "bg-tray text-muted" };
  }
  if (r.scope_outcome === "removed_by_client") {
    return {
      label: "Removed",
      className: "bg-[#f6dfdc] text-[#b4503e]",
    };
  }
  switch (r.category) {
    case "confirmed":
      return { label: "Confirmed", className: "bg-[#dff0e4] text-[#2f7a4d]" };
    case "unclear":
      return { label: "Unclear", className: "bg-sand/60 text-ink" };
    case "missing":
      return { label: "Missing", className: "bg-[#f6dfdc] text-[#b4503e]" };
  }
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export default function RequirementsView({
  requirements,
  recentProjects,
  error = null,
}: {
  requirements: BuilderRequirementItem[];
  recentProjects: BuilderDashboardProjectRow[];
  error?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const play = useRevealed();

  const [chip, setChip] = useState<FilterChip>("all");
  const [kindFilter, setKindFilter] = useState<"all" | RequirementKind>("all");

  useEffect(() => {
    if (!play || !ref.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-seg]",
        { scaleX: 0 },
        {
          scaleX: 1,
          transformOrigin: "left center",
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.1,
          delay: 0.25,
        }
      );
      gsap.fromTo(
        "[data-prog]",
        { scaleX: 0 },
        {
          scaleX: 1,
          transformOrigin: "left center",
          duration: 0.8,
          ease: "power3.out",
          stagger: 0.05,
          delay: 0.35,
        }
      );
    }, ref);
    return () => ctx.revert();
  }, [play]);

  const counts = useMemo(() => {
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    let newScope = 0;
    let notRequired = 0;

    for (const r of requirements) {
      if (r.scope_outcome === "not_required") {
        notRequired += 1;
      } else if (r.scope_outcome === "active") {
        if (r.category === "confirmed") confirmed += 1;
        else if (r.category === "unclear") unclear += 1;
        else if (r.category === "missing") missing += 1;
      }
      if (r.is_new_scope) {
        newScope += 1;
      }
    }

    return {
      confirmed,
      unclear,
      missing,
      newScope,
      notRequired,
      total: requirements.length,
    };
  }, [requirements]);

  const segments = useMemo(
    () => [
      {
        key: "confirmed" as const,
        label: "Confirmed",
        n: counts.confirmed,
        color: "#86bd96",
      },
      {
        key: "unclear" as const,
        label: "Unclear",
        n: counts.unclear,
        color: "#e6d6a3",
      },
      {
        key: "missing" as const,
        label: "Missing",
        n: counts.missing,
        color: "#e6a49a",
      },
      {
        key: "new_scope" as const,
        label: "New scope",
        n: counts.newScope,
        color: "#7db3db",
      },
      {
        key: "not_required" as const,
        label: "Not required",
        n: counts.notRequired,
        color: "#bfcbd1",
      },
    ],
    [counts]
  );

  const filtered = useMemo(() => {
    return requirements.filter((r) => {
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      switch (chip) {
        case "confirmed":
          return r.scope_outcome === "active" && r.category === "confirmed";
        case "unclear":
          return r.scope_outcome === "active" && r.category === "unclear";
        case "missing":
          return r.scope_outcome === "active" && r.category === "missing";
        case "new_scope":
          return r.is_new_scope;
        case "not_required":
          return r.scope_outcome === "not_required";
        case "all":
        default:
          return true;
      }
    });
  }, [requirements, chip, kindFilter]);

  function handleExportCsv() {
    const header = [
      "Key",
      "Project",
      "Type",
      "Status",
      "Description",
      "Evidence",
      "Source",
      "Updated",
    ];
    const lines = [
      header.join(","),
      ...filtered.map((r) => {
        const badge = getStatusBadge(r);
        return [
          r.req_key,
          r.projects.name,
          r.kind,
          badge.label,
          r.description,
          r.evidence_quote ?? "none",
          SOURCE_LABELS[r.evidence_source],
          formatDate(r.updated_at ?? r.created_at),
        ]
          .map(csvEscape)
          .join(",");
      }),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-requirements.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) {
    return (
      <Card className="flex items-center justify-between p-6 text-[12px]">
        <span className="text-[#b4503e]">{error}</span>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium hover:bg-tray"
        >
          Retry
        </button>
      </Card>
    );
  }

  const barTotal = segments.reduce((sum, s) => sum + s.n, 0);

  return (
    <div ref={ref} className="space-y-4">
      <Card className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[15px] font-semibold">
              Where requirements stand
            </div>
            <div className="text-[11px] text-muted">
              Tap a status to filter the table
            </div>
          </div>
          <div className="text-[17px] font-semibold">
            <CountUp
              to={counts.total}
              start={play}
              delay={0.25}
              suffix=" items"
            />
          </div>
        </div>

        <div className="mt-4 flex gap-1.5">
          {barTotal === 0 ? (
            <div className="h-3.5 w-full rounded-full bg-tray" />
          ) : (
            segments
              .filter((s) => s.n > 0)
              .map((s) => (
                <div
                  key={s.key}
                  data-seg
                  className="h-3.5 rounded-full"
                  style={{ background: s.color, flex: s.n }}
                />
              ))
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {segments.map((s) => {
            const active = chip === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setChip(active ? "all" : s.key)}
                aria-pressed={active}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors",
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-ink hover:bg-tray"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: s.color }}
                />
                {s.label} <b>{s.n}</b>
              </button>
            );
          })}
        </div>
      </Card>

      {recentProjects.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {recentProjects.slice(0, 8).map((p) => {
            const confirmed = Number(p.confirmed_count ?? 0);
            const unclear = Number(p.unclear_count ?? 0);
            const missing = Number(p.missing_count ?? 0);
            const total = confirmed + unclear + missing;
            const confirmedPct =
              total > 0 ? Math.round((confirmed / total) * 100) : 0;

            return (
              <Link
                key={p.project_id}
                href={`/projects/${p.project_id}`}
                className="block"
              >
                <Card className="p-4 transition-transform hover:-translate-y-0.5">
                  <div className="flex items-center gap-1.5 truncate text-[11px] text-muted">
                    <FolderKanban size={11} className="shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="mt-2 text-[22px] font-semibold leading-none tracking-tight">
                    <CountUp to={total} start={play} delay={0.35} />{" "}
                    <span className="text-[11px] font-medium text-muted">
                      items
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-tray">
                      <div
                        data-prog
                        className="h-full rounded-full bg-forest"
                        style={{ width: `${confirmedPct}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-[10px] text-muted">
                      {confirmedPct}% confirmed
                    </span>
                  </div>
                  <div className="mt-2 text-[10px] text-muted">
                    {p.pending_changes} pending changes
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : null}

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold">All requirements</div>
            <div className="text-[11px] text-muted">
              {filtered.length} shown
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium hover:bg-tray">
              <ListFilter size={13} className="text-muted" />
              <select
                value={kindFilter}
                onChange={(e) =>
                  setKindFilter(e.target.value as "all" | RequirementKind)
                }
                aria-label="Filter by requirement type"
                className="bg-transparent text-[12px] font-medium text-ink outline-none"
              >
                {KIND_OPTIONS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium hover:bg-tray disabled:opacity-50"
            >
              <Download size={13} className="text-muted" /> CSV
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-muted shadow-pill">
              <FileCheck2 size={18} />
            </span>
            <p className="mt-3 text-[14px] font-semibold">
              {requirements.length === 0
                ? "No requirements yet"
                : "No matching requirements"}
            </p>
            <p className="mt-1 max-w-sm text-[12px] text-muted">
              {requirements.length === 0
                ? "Analyse a pasted client request inside a project to extract evidence-backed requirements."
                : "Clear the active status or type filter to see all requirements."}
            </p>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] text-muted">
                <tr className="border-b border-line">
                  <th className="pb-2 font-medium">Requirement</th>
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Evidence</th>
                  <th className="pb-2 font-medium">Source</th>
                  <th className="pb-2 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const badge = getStatusBadge(r);
                  return (
                    <tr
                      key={r.id}
                      onClick={() =>
                        router.push(`/projects/${r.project_id}?req=${r.id}`)
                      }
                      className="cursor-pointer border-b border-line/70 transition-colors last:border-0 hover:bg-tray/60"
                    >
                      <td className="max-w-[320px] py-3 pr-4">
                        <div className="truncate font-semibold text-ink">
                          <span className="mr-1.5 text-muted">{r.req_key}</span>
                          {r.description}
                        </div>
                        <div className="truncate text-[10px] text-muted">
                          {r.projects.name}
                        </div>
                      </td>
                      <td className="py-3 pr-4 capitalize text-ink">
                        {r.kind}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[10px] font-medium",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="max-w-[240px] py-3 pr-4">
                        {r.evidence_quote ? (
                          <span className="line-clamp-1 italic text-muted">
                            &ldquo;{r.evidence_quote}&rdquo;
                          </span>
                        ) : (
                          <span className="text-muted">none</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-ink">
                        {SOURCE_LABELS[r.evidence_source]}
                      </td>
                      <td className="py-3 text-muted">
                        {formatDate(r.updated_at ?? r.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
