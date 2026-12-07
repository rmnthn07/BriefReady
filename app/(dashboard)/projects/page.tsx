import type { Metadata } from "next";
import ProjectsView from "@/components/views/ProjectsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { listDashboardClients, listDashboardProjects } from "@/lib/db";

export const metadata: Metadata = {
  title: "Projects · BriefReady",
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const builder = await getCurrentBuilder();
  const sp = await searchParams;

  let initialProjects: Awaited<ReturnType<typeof listDashboardProjects>> = [];
  let clients: Awaited<ReturnType<typeof listDashboardClients>> = [];
  let initialError: string | null = null;

  try {
    [initialProjects, clients] = await Promise.all([
      listDashboardProjects(builder.id),
      listDashboardClients(builder.id, { includeArchived: false }),
    ]);
  } catch (err) {
    console.error("ProjectsPage load error:", err);
    initialError = "Unable to load projects right now.";
  }

  return (
    <ProjectsView
      initialProjects={initialProjects}
      clients={clients}
      initialError={initialError}
      initialOpenNew={sp.new === "1"}
    />
  );
}
