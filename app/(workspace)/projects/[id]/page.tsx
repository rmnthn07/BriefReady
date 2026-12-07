import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { normalizeWorkspaceTab } from "@/lib/workspace-tabs";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getNotificationFeed, getWorkspaceProjectBundle } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = {
  title: "Project Workspace · BriefReady",
};

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const builder = await getCurrentBuilder();
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  if (!UUID_RE.test(id)) {
    notFound();
  }

  let bundle: Awaited<ReturnType<typeof getWorkspaceProjectBundle>> = null;
  let unreadNotificationsCount = 0;
  let error: string | null = null;

  try {
    const [loadedBundle, feed] = await Promise.all([
      getWorkspaceProjectBundle(id, builder.id),
      getNotificationFeed(builder.id).catch(() => ({ items: [], unreadCount: 0 })),
    ]);
    bundle = loadedBundle;
    unreadNotificationsCount = feed.unreadCount;
  } catch (err) {
    console.error("ProjectWorkspacePage load error:", err);
    error = "Unable to load project workspace right now.";
  }

  if (!error && !bundle) {
    notFound();
  }

  return (
    <WorkspaceShell
      bundle={bundle}
      initialTab={normalizeWorkspaceTab(sp.tab)}
      unreadNotificationsCount={unreadNotificationsCount}
      error={error}
    />
  );
}
