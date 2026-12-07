"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { BarChart3, Download } from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import AreaChart from "@/components/charts/AreaChart";
import { useRevealed } from "@/lib/RevealContext";
import type { InsightsRawData } from "@/lib/db";
import { cn } from "@/lib/cn";
import { EASE_BEZIER } from "@/lib/timing";

type RangeKey = "1 month" | "12 months" | "24 months";
const RANGES: RangeKey[] = ["1 month", "12 months", "24 months"];

function getCutoffDate(range: RangeKey): Date {
  const now = new Date();
  const months = range === "1 month" ? 1 : range === "12 months" ? 12 : 24;
  return new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
}

function buildMonthBuckets(range: RangeKey): Array<{ key: string; label: string }> {
  const now = new Date();
  const count = range === "1 month" ? 4 : range === "12 months" ? 12 : 24;

  if (range === "1 month") {
    // Weekly buckets for 1 month so the line chart has 4 meaningful points
    const buckets: Array<{ key: string; label: string }> = [];
    for (let i = 3; i >= 0; i--) {
      const start = new Date(now.getTime() - (i + 1) * 7 * 86400000);
      buckets.push({
        key: `w${3 - i}`,
        label: start.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      });
    }
    return buckets;
  }

  const buckets: Array<{ key: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    buckets.push({ key, label });
  }
  return buckets;
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export default function InsightsView({
  data,
  error = null,
}: {
  data: InsightsRawData | null;
  error?: string | null;
}) {
  const router = useRouter();
  const play = useRevealed();
  const [range, setRange] = useState<RangeKey>("12 months");

  const computed = useMemo(() => {
    if (!data) return null;

    const now = new Date();
    const cutoff =
      range === "1 month"
        ? new Date(now.getTime() - 28 * 86400000)
        : getCutoffDate(range);

    const projectsInRange = data.projects.filter(
      (p) => new Date(p.created_at) >= cutoff
    );
    const finalisedInRange = data.finalisedBriefs.filter(
      (b) => new Date(b.finalised_at) >= cutoff
    );
    const linksInRange = data.questionLinks.filter(
      (l) => !l.revoked && new Date(l.created_at) >= cutoff
    );
    const reqsInRange = data.requirements.filter(
      (r) => new Date(r.created_at) >= cutoff
    );

    // Avg days to finalise
    let avgDays = 0;
    if (finalisedInRange.length > 0) {
      const totalDays = finalisedInRange.reduce((sum, b) => {
        const ms =
          new Date(b.finalised_at).getTime() -
          new Date(b.project_created_at).getTime();
        return sum + Math.max(0, ms / 86400000);
      }, 0);
      avgDays = Math.round((totalDays / finalisedInRange.length) * 10) / 10;
    }

    // Client response rate
    const sentRounds = linksInRange.length;
    const answeredRounds = linksInRange.filter((l) => l.submitted_at !== null).length;
    const responseRate =
      sentRounds > 0 ? Math.round((answeredRounds / sentRounds) * 100) : 0;

    // Series for AreaChart
    const buckets = buildMonthBuckets(range);
    const startedSeries = new Array(buckets.length).fill(0) as number[];
    const finalisedSeries = new Array(buckets.length).fill(0) as number[];

    if (range === "1 month") {
      const baseMs = now.getTime() - 28 * 86400000;
      for (const p of projectsInRange) {
        const idx = Math.min(
          3,
          Math.max(0, Math.floor((new Date(p.created_at).getTime() - baseMs) / (7 * 86400000)))
        );
        startedSeries[idx] += 1;
      }
      for (const b of finalisedInRange) {
        const idx = Math.min(
          3,
          Math.max(0, Math.floor((new Date(b.finalised_at).getTime() - baseMs) / (7 * 86400000)))
        );
        finalisedSeries[idx] += 1;
      }
    } else {
      const keyIndex = new Map(buckets.map((b, i) => [b.key, i]));
      for (const p of projectsInRange) {
        const d = new Date(p.created_at);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const idx = keyIndex.get(k);
        if (idx !== undefined) startedSeries[idx] += 1;
      }
      for (const b of finalisedInRange) {
        const d = new Date(b.finalised_at);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const idx = keyIndex.get(k);
        if (idx !== undefined) finalisedSeries[idx] += 1;
      }
    }

    // Where requirements land
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    let addedByClient = 0;
    for (const r of reqsInRange) {
      if (r.is_new_scope || r.evidence_source === "client_response") {
        addedByClient += 1;
      }
      if (r.scope_outcome === "active") {
        if (r.category === "confirmed") confirmed += 1;
        else if (r.category === "unclear") unclear += 1;
        else if (r.category === "missing") missing += 1;
      }
    }
    const landTotal = confirmed + unclear + missing + addedByClient;
    const pct = (n: number) =>
      landTotal > 0 ? Math.round((n / landTotal) * 100) : 0;

    return {
      projectsInRange,
      projectsStarted: projectsInRange.length,
      briefsFinalised: finalisedInRange.length,
      avgDays,
      sentRounds,
      answeredRounds,
      responseRate,
      labels: buckets.map((b) => b.label),
      startedSeries,
      finalisedSeries,
      landRows: [
        {
          label: "Confirmed",
          count: confirmed,
          pct: pct(confirmed),
          color: "#86bd96",
        },
        {
          label: "Unclear",
          count: unclear,
          pct: pct(unclear),
          color: "#e6d6a3",
        },
        {
          label: "Missing",
          count: missing,
          pct: pct(missing),
          color: "#e6a49a",
        },
        {
          label: "Added by client",
          count: addedByClient,
          pct: pct(addedByClient),
          color: "#7db3db",
        },
      ],
    };
  }, [data, range]);

  if (error || !computed) {
    return (
      <Card className="flex items-center justify-between p-6 text-[12px]">
        <span className="text-[#b4503e]">
          {error ?? "Unable to load insights."}
        </span>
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

  function handleExportCsv() {
    if (!computed) return;
    const header = [
      "Project",
      "Client",
      "Company",
      "Stage",
      "Confirmed",
      "Unclear",
      "Missing",
      "Pending changes",
      "Created",
      "Updated",
    ];
    const lines = [
      header.join(","),
      ...computed.projectsInRange.map((p) =>
        [
          p.name,
          p.client_name ?? "",
          p.client_company ?? "",
          p.project_status,
          String(p.confirmed_count ?? 0),
          String(p.unclear_count),
          String(p.missing_count),
          String(p.pending_changes),
          p.created_at,
          p.updated_at,
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `briefready-insights-${range.replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset =
    ringCircumference * (1 - Math.min(100, Math.max(0, computed.responseRate)) / 100);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex rounded-2xl bg-white/70 p-1 shadow-pill">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                "relative z-10 rounded-xl px-4 py-2 text-[12px] font-medium",
                range === r ? "text-ink" : "text-muted hover:text-ink"
              )}
            >
              {range === r ? (
                <motion.span
                  layoutId="insights-range"
                  className="absolute inset-0 -z-10 rounded-xl bg-white shadow-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              {r}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={computed.projectsInRange.length === 0}
          className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[12px] font-semibold shadow-pill transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Download size={13} /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="text-[11px] text-muted">Projects started</div>
          <div className="mt-2 text-[28px] font-semibold leading-none tracking-tight">
            <CountUp to={computed.projectsStarted} start={play} delay={0.25} />
          </div>
          <div className="mt-2 text-[11px] text-muted">In {range}</div>
        </Card>

        <Card className="p-5">
          <div className="text-[11px] text-muted">Briefs finalised</div>
          <div className="mt-2 text-[28px] font-semibold leading-none tracking-tight">
            <CountUp to={computed.briefsFinalised} start={play} delay={0.25} />
          </div>
          <div className="mt-2 text-[11px] text-[#1e5a8a]">
            Mutually approved
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-[11px] text-muted">Avg. days to finalise</div>
          <div className="mt-2 text-[28px] font-semibold leading-none tracking-tight">
            {computed.briefsFinalised > 0 ? (
              <CountUp
                to={computed.avgDays}
                decimals={1}
                start={play}
                delay={0.25}
              />
            ) : (
              "—"
            )}
          </div>
          <div className="mt-2 text-[11px] text-muted">
            {computed.briefsFinalised > 0
              ? "From request to Final"
              : "No finalised briefs yet"}
          </div>
        </Card>

        <Card className="flex items-center gap-4 p-5">
          <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90">
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="#eeede9"
              strokeWidth="8"
            />
            <motion.circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="#24527a"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              initial={{ strokeDashoffset: ringCircumference }}
              animate={{
                strokeDashoffset: play ? ringOffset : ringCircumference,
              }}
              transition={{ duration: 1.1, delay: 0.35, ease: EASE_BEZIER }}
            />
          </svg>
          <div>
            <div className="text-[22px] font-semibold">
              <CountUp
                to={computed.responseRate}
                suffix="%"
                start={play}
                delay={0.35}
              />
            </div>
            <div className="text-[11px] text-muted">Client response rate</div>
            <div className="text-[10px] text-muted">
              {computed.answeredRounds} / {computed.sentRounds} rounds
            </div>
          </div>
        </Card>
      </div>

      {data && data.projects.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-tray text-muted">
            <BarChart3 size={18} />
          </span>
          <p className="mt-3 text-[14px] font-semibold">No insights yet</p>
          <p className="mt-1 max-w-sm text-[12px] text-muted">
            Create your first project and run an analysis to see scoping and
            approval metrics here.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <div className="text-[15px] font-semibold">
                  Projects started vs finalised
                </div>
                <div className="text-[11px] text-muted">
                  {range === "1 month" ? "Weekly counts" : "Monthly counts"}
                </div>
              </div>
              <div className="flex gap-4 text-[11px]">
                <span className="flex items-center gap-1.5">
                  <i className="h-2 w-2 rounded-full bg-forest" /> Started
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="h-2 w-2 rounded-full bg-lilac" /> Finalised
                </span>
              </div>
            </div>
            <AreaChart
              a={computed.startedSeries}
              b={computed.finalisedSeries}
              labels={computed.labels}
              play={play}
            />
          </Card>

          <Card className="p-5">
            <div className="text-[15px] font-semibold">
              Where requirements land
            </div>
            <ul className="mt-4 space-y-4">
              {computed.landRows.map((row) => (
                <li key={row.label}>
                  <div className="mb-1.5 flex justify-between text-[12px]">
                    <span>{row.label}</span>
                    <span>
                      <b>{row.count}</b>{" "}
                      <span className="text-muted">({row.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-tray">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: row.color }}
                      initial={{ width: 0 }}
                      animate={{ width: play ? `${row.pct}%` : 0 }}
                      transition={{
                        duration: 0.9,
                        delay: 0.45,
                        ease: EASE_BEZIER,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
