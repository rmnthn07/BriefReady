import Card from "@/components/ui/Card";

export default function DashboardContentLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="h-32 animate-pulse p-5">
            <div className="h-full rounded-2xl bg-tray/60" />
          </Card>
        ))}
      </div>
      <Card className="h-72 animate-pulse p-5">
        <div className="h-full rounded-2xl bg-tray/60" />
      </Card>
    </div>
  );
}
