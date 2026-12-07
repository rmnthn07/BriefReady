"use client";

import Link from "next/link";
import { AlertCircle, ChevronLeft } from "lucide-react";
import Card from "@/components/ui/Card";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link
          href="/projects"
          aria-label="Back to projects"
          className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-x-0.5"
        >
          <ChevronLeft size={18} />
        </Link>
        <span className="text-[14px] font-semibold text-ink">
          Back to projects
        </span>
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-6 text-[12px]">
        <div className="flex items-center gap-2.5 text-ink">
          <AlertCircle size={16} className="shrink-0 text-muted" />
          <span>
            {error.message || "Unable to load project workspace right now."}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/projects"
            className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-tray"
          >
            Back to projects
          </Link>
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-ink px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
          >
            Retry
          </button>
        </div>
      </Card>
    </div>
  );
}
