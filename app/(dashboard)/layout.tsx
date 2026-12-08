import AppShell from "@/components/AppShell";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getApprovalsAttentionCount, getNotificationFeed } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Shared layout for all BriefReady dashboard routes.
 * Keeps Sidebar, Header, and AppShell mounted across client-side navigations.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const builder = await getCurrentBuilder();
  const [approvalsCount, notifications] = await Promise.all([
    getApprovalsAttentionCount(builder.id),
    getNotificationFeed(builder.id),
  ]);

  return (
    <AppShell
      builder={builder}
      approvalsCount={approvalsCount}
      notifications={notifications}
    >
      {children}
    </AppShell>
  );
}
