import Card from "@/components/ui/Card";

export default function WorkspaceLoading() {
  return (
    <div className="flex h-full flex-col gap-4" aria-busy="true">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-full bg-white/80" />
          <div className="space-y-1.5">
            <div className="h-3 w-32 animate-pulse rounded bg-white/70" />
            <div className="h-6 w-56 animate-pulse rounded bg-white/80" />
          </div>
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <div className="h-10 w-32 animate-pulse rounded-full bg-white/80" />
          <div className="h-10 w-10 animate-pulse rounded-full bg-white/80" />
          <div className="h-10 w-10 animate-pulse rounded-full bg-white/80" />
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-5 md:min-h-0 md:grid-cols-[2fr_3fr]">
        <Card className="h-80 animate-pulse p-5 md:h-full">
          <div className="h-full rounded-2xl bg-tray/60" />
        </Card>
        <Card className="h-96 animate-pulse p-5 md:h-full">
          <div className="h-full rounded-2xl bg-tray/60" />
        </Card>
      </div>
    </div>
  );
}
