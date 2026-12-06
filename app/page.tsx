import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getAuthenticatedBuilder } from "@/lib/auth/session";

export default async function HomePage() {
  const builder = await getAuthenticatedBuilder();
  if (!builder) {
    redirect("/login");
  }

  return <AppShell builder={builder} />;
}
