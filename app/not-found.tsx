import Link from "next/link";
import Card from "@/components/ui/Card";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <Card className="w-full max-w-md p-8 text-center">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted">
          404
        </div>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-ink">
          Page not found
        </h1>
        <p className="mt-2 text-[13px] text-muted">
          The page or project you requested does not exist or belongs to another
          workspace.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center rounded-2xl bg-ink px-5 py-2.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          Back to dashboard
        </Link>
      </Card>
    </main>
  );
}
