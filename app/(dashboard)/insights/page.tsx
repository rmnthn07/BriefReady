import type { Metadata } from "next";
import InsightsView from "@/components/views/InsightsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getInsightsData } from "@/lib/db";

export const metadata: Metadata = {
  title: "Insights · BriefReady",
};

export default async function InsightsPage() {
  const builder = await getCurrentBuilder();

  let data: Awaited<ReturnType<typeof getInsightsData>> | null = null;
  let error: string | null = null;

  try {
    data = await getInsightsData(builder.id);
  } catch (err) {
    console.error("InsightsPage load error:", err);
    error = "Unable to load insights right now.";
  }

  return <InsightsView data={data} error={error} />;
}
