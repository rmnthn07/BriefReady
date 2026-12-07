import type { Metadata } from "next";
import RequirementsView from "@/components/views/RequirementsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { listDashboardProjects, listDashboardRequirements } from "@/lib/db";

export const metadata: Metadata = {
  title: "Requirements · BriefReady",
};

export default async function RequirementsPage() {
  const builder = await getCurrentBuilder();

  let requirements: Awaited<ReturnType<typeof listDashboardRequirements>> =
    [];
  let recentProjects: Awaited<ReturnType<typeof listDashboardProjects>> = [];
  let error: string | null = null;

  try {
    [requirements, recentProjects] = await Promise.all([
      listDashboardRequirements(builder.id),
      listDashboardProjects(builder.id),
    ]);
  } catch (err) {
    console.error("RequirementsPage load error:", err);
    error = "Unable to load requirements right now.";
  }

  return (
    <RequirementsView
      requirements={requirements}
      recentProjects={recentProjects}
      error={error}
    />
  );
}
