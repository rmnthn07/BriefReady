import type { Metadata } from "next";
import ClientsView from "@/components/views/ClientsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { listBuilderClients } from "@/lib/db";

export const metadata: Metadata = {
  title: "Clients · BriefReady",
};

export default async function ClientsPage() {
  const builder = await getCurrentBuilder();

  let initialClients: Awaited<ReturnType<typeof listBuilderClients>> = [];
  let initialError: string | null = null;

  try {
    initialClients = await listBuilderClients(builder.id, {
      includeArchived: false,
    });
  } catch (err) {
    console.error("ClientsPage load error:", err);
    initialError = "Unable to load clients right now.";
  }

  return (
    <ClientsView
      initialClients={initialClients}
      initialError={initialError}
    />
  );
}
