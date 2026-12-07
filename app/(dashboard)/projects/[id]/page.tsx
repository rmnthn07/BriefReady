import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Card from "@/components/ui/Card";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getOwnedProject } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = {
  title: "Project Workspace · BriefReady",
};

export default async function ProjectWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const builder = await getCurrentBuilder();
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    notFound();
  }

  const project = await getOwnedProject(id, builder.id);
  if (!project) {
    notFound();
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink"
          >
            <ArrowLeft size={12} /> Back to projects
          </Link>
          <h2 className="mt-1.5 text-[18px] font-semibold text-ink">
            {project.name}
          </h2>
        </div>
        <span className="rounded-full bg-tray px-3 py-1 text-[11px] font-medium capitalize text-ink">
          {project.status}
        </span>
      </div>

      <div className="mt-4">
        <div className="text-[11px] font-medium text-muted">
          Original client request (read-only)
        </div>
        <p className="mt-2 whitespace-pre-wrap rounded-2xl border border-line bg-tray/50 p-4 text-[12px] leading-relaxed text-ink">
          {project.original_request}
        </p>
      </div>
    </Card>
  );
}
