import type { Metadata } from "next";
import OverviewView from "@/components/views/OverviewView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getDashboardOverviewStats } from "@/lib/db";

export const metadata: Metadata = {
  title: "Dashboard · BriefReady",
};

export default async function DashboardPage() {
  const builder = await getCurrentBuilder();

  let stats: Awaited<ReturnType<typeof getDashboardOverviewStats>> | null =
    null;
  let error: string | null = null;

  try {
    stats = await getDashboardOverviewStats(builder.id);
  } catch (err) {
    console.error("DashboardPage load error:", err);
    error = "Unable to load dashboard overview right now.";
  }

  return <OverviewView stats={stats} error={error} />;
}
