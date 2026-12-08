import { getCurrentBuilder } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Focused full-width layout for /projects/[id] and /projects/[id]/review.
 * Preserves the warm-grey canvas and rounded frame without rendering the sidebar.
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await getCurrentBuilder();

  return (
    <div className="min-h-dvh bg-canvas md:h-screen md:overflow-hidden">
      <div className="mx-2 mt-2 min-h-[calc(100dvh-8px)] rounded-t-[28px] bg-frame md:mx-3 md:mt-3 md:h-[calc(100vh-12px)] md:overflow-hidden md:rounded-t-[32px]">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col px-4 pb-4 pt-4 md:px-6 md:pb-5 md:pt-5">
          {children}
        </div>
      </div>
    </div>
  );
}
