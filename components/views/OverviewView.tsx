"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Clock,
  FolderKanban,
  GitPullRequest,
  Sparkles,
} from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import BarChart from "@/components/charts/BarChart";
import Donut from "@/components/charts/Donut";
import { useRevealed } from "@/lib/RevealContext";
import type {
  BuilderDashboardProjectRow,
  DashboardOverviewStats,
} from "@/lib/db";
import { cn } from "@/lib/cn";

const EVENT_LABELS: Record<string, string> = {
  project_created: "Project created",
  analysed: "Request analysed",
  link_generated: "Client link generated",
  responses_received: "Client submitted answers",
  reconciled: "Answers reconciled",
  changes_applied: "Changes applied",
  final_drafted: "Final brief drafted",
  client_assigned: "Client assigned",
  archived: "Project archived",
  changes_requested: "Changes requested",
  rejected: "Brief rejected",
  client_approved: "Client approved",
  finalised: "Brief reached Final",
};

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

function getAttentionChip(p: BuilderDashboardProjectRow): {
  label: string;
  className: string;
} {
  if (
    p.active_brief_status === "changes_requested" ||
    p.active_brief_status === "rejected"
  ) {
    return {
      label:
        p.active_brief_status === "rejected"
          ? "Changes requested"
          : "Changes requested",
      className: "bg-[#f6dfdc] text-[#b4503e]",
    };
  }
  if (Number(p.pending_changes) > 0) {
    return {
      label: "Pending changes",
      className: "bg-sand/60 text-ink",
    };
  }
  if (p.project_status === "reconciling") {
    return {
      label: "Review answers",
      className: "bg-[#dcebf7] text-[#1e5a8a]",
    };
  }
  if (
    Number(p.awaiting_client_answers) > 0 ||
    p.active_brief_status === "awaiting_client"
  ) {
    return {
      label: "Awaiting client",
      className: "bg-tray text-muted",
    };
  }
  if (p.project_status === "finalised") {
    return {
      label: "Final",
      className: "bg-[#dff0e4] text-[#2f7a4d]",
    };
  }
  return {
    label: "Review answers",
    className: "bg-[#dcebf7] text-[#1e5a8a]",
  };
}

function Stat({
  icon,
  tint,
  label,
  to,
  trend,
  subtext,
  play,
}: {
  icon: React.ReactNode;
  tint: string;
  label: string;
  to: number;
  trend?: string | null;
  subtext: string;
  play: boolean;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className="grid h-10 w-10 place-items-center rounded-full"
            style={{ background: tint }}
          >
            {icon}
          </span>
          <span className="text-[15px] font-semibold">{label}</span>
        </div>
      </div>
      <div className="mt-5 flex items-end gap-3">
        <CountUp
          to={to}
          start={play}
          delay={0.25}
          className="text-[32px] font-semibold leading-none tracking-tight"
        />
        {trend ? (
          <span className="mb-0.5 flex items-center gap-0.5 rounded-md bg-[#dcebf7] px-1.5 py-0.5 text-[11px] font-semibold text-[#1e5a8a]">
            <ArrowUpRight size={11} /> {trend}
          </span>
        ) : null}
        <span className="mb-0.5 text-[11px] text-muted">{subtext}</span>
      </div>
    </Card>
  );
}

export default function OverviewView({
  stats,
  error = null,
}: {
  stats: DashboardOverviewStats | null;
  error?: string | null;
}) {
  const router = useRouter();
  const play = useRevealed();

  if (error || !stats) {
    return (
      <Card className="flex items-center justify-between p-6 text-[12px]">
        <span className="text-[#b4503e]">
          {error ?? "Unable to load dashboard overview."}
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

  const activeTrend =
    stats.lastMonthCreatedCount > 0
      ? `${Math.round(
          ((stats.thisMonthCreatedCount - stats.lastMonthCreatedCount) /
            stats.lastMonthCreatedCount) *
            100
        )}%`
      : null;

  const activeSubtext =
    stats.lastMonthCreatedCount > 0
      ? `Last month ${stats.lastMonthCreatedCount} created`
      : "No projects created last month";

  const stageData = [
    { label: "Draft", v: stats.stageCounts.draft },
    { label: "Clarifying", v: stats.stageCounts.clarifying },
    { label: "Reconciling", v: stats.stageCounts.reconciling },
    { label: "Updated", v: stats.stageCounts.updated },
    { label: "Finalised", v: stats.stageCounts.finalised },
  ];

  const defaultStageIdx = Math.max(
    0,
    stageData.findIndex((s) => s.v > 0)
  );

  const reqTotal =
    stats.requirementCounts.confirmed +
    stats.requirementCounts.unclear +
    stats.requirementCounts.missing;

  const reqSegments = [
    {
      label: "Confirmed",
      count: stats.requirementCounts.confirmed,
      pct: reqTotal > 0 ? stats.requirementCounts.confirmed / reqTotal : 0,
      color: "#86bd96",
    },
    {
      label: "Unclear",
      count: stats.requirementCounts.unclear,
      pct: reqTotal > 0 ? stats.requirementCounts.unclear / reqTotal : 0,
      color: "#e6d6a3",
    },
    {
      label: "Missing",
      count: stats.requirementCounts.missing,
      pct: reqTotal > 0 ? stats.requirementCounts.missing / reqTotal : 0,
      color: "#e6a49a",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Stat
        play={play}
        tint="#e5eff8"
        icon={<FolderKanban size={17} className="text-forest" />}
        label="Active projects"
        to={stats.activeProjectsCount}
        trend={activeTrend}
        subtext={activeSubtext}
      />
      <Stat
        play={play}
        tint="#f7ecd2"
        icon={<Clock size={17} className="text-[#8a6a1f]" />}
        label="Awaiting client"
        to={stats.awaitingClientCount}
        subtext="Open rounds & briefs awaiting approval"
      />
      <Stat
        play={play}
        tint="#ece9f6"
        icon={<GitPullRequest size={17} className="text-[#5d56a0]" />}
        label="Needs your action"
        to={stats.needsActionCount}
        subtext="Pending proposals & change requests"
      />

      <Card className="p-5 lg:col-span-2">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[15px] font-semibold">Projects by stage</div>
            <div className="text-[11px] text-muted">
              Current pipeline across all non-archived briefs
            </div>
          </div>
          <Link
            href="/projects"
            className="rounded-xl border border-line px-3 py-2 text-[12px] font-medium transition-colors hover:bg-tray"
          >
            View all
          </Link>
        </div>
        <BarChart
          data={stageData}
          play={play}
          defaultActive={defaultStageIdx}
        />
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-semibold">Requirement mix</span>
          <Link
            href="/requirements"
            className="text-[12px] text-muted hover:text-ink"
          >
            See all
          </Link>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <div className="-ml-2 scale-[.88]">
            <Donut
              segments={reqSegments}
              total={reqTotal}
              play={play}
              subtitle="Total items"
            />
          </div>
          <ul className="space-y-3 text-[12px]">
            {reqSegments.map((c) => (
              <li key={c.label} className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: c.color }}
                />
                <span>{c.label}</span>
                <span className="ml-auto font-semibold text-ink">
                  {c.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card className="p-5 lg:col-span-1">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[15px] font-semibold">Recent activity</span>
          <Link
            href="/projects"
            className="text-[12px] text-muted hover:text-ink"
          >
            Projects
          </Link>
        </div>
        {stats.recentEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-4 py-8 text-center">
            <Sparkles size={16} className="text-muted" />
            <p className="mt-2 text-[12px] font-medium text-ink">
              No activity yet
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              Create a project to start tracking brief milestones.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {stats.recentEvents.map((ev) => (
              <li key={ev.id}>
                <Link
                  href={`/projects/${ev.project_id}`}
                  className="flex items-center justify-between py-3 text-[13px] transition-colors hover:opacity-80"
                >
                  <div className="min-w-0 pr-3">
                    <div className="truncate font-semibold">
                      {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                    </div>
                    <div className="truncate text-[11px] text-muted">
                      {ev.projects?.name ?? "Project"}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">
                    {formatShortDate(ev.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5 lg:col-span-2">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[15px] font-semibold">Needs attention</span>
          <Link
            href="/approvals"
            className="text-[12px] text-muted hover:text-ink"
          >
            Approvals
          </Link>
        </div>
        {stats.attentionProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-4 py-8 text-center">
            <p className="text-[12px] font-medium text-ink">
              Nothing needs attention right now
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              Projects awaiting answers, pending changes, or approval appear
              here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {stats.attentionProjects.map((p) => {
              const chip = getAttentionChip(p);
              return (
                <li key={p.project_id}>
                  <Link
                    href={`/projects/${p.project_id}`}
                    className="flex items-center justify-between py-3 text-[13px] transition-colors hover:bg-tray/50"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate font-semibold text-ink">
                        {p.name}
                      </div>
                      <div className="truncate text-[11px] text-muted">
                        {p.client_name
                          ? p.client_company
                            ? `${p.client_name} · ${p.client_company}`
                            : p.client_name
                          : "No client assigned"}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium",
                        chip.className
                      )}
                    >
                      {chip.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
