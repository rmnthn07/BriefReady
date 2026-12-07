import type { Metadata } from "next";
import ApprovalsView from "@/components/views/ApprovalsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { listDashboardApprovals } from "@/lib/db";

export const metadata: Metadata = {
  title: "Approvals · BriefReady",
};

export default async function ApprovalsPage() {
  const builder = await getCurrentBuilder();

  let items: Awaited<ReturnType<typeof listDashboardApprovals>> = [];
  let error: string | null = null;

  try {
    items = await listDashboardApprovals(builder.id);
  } catch (err) {
    console.error("ApprovalsPage load error:", err);
    error = "Unable to load approvals right now.";
  }

  return <ApprovalsView items={items} error={error} />;
}
