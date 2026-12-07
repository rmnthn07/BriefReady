import type { Metadata } from "next";
import SettingsView from "@/components/views/SettingsView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getBuilderByEmailForAuth } from "@/lib/db";

export const metadata: Metadata = {
  title: "Settings · BriefReady",
};

export default async function SettingsPage() {
  const builder = await getCurrentBuilder();
  const full = await getBuilderByEmailForAuth(builder.email);
  const hasLocalPassword = full ? !full.password_hash.startsWith("!") : true;

  return <SettingsView builder={builder} hasLocalPassword={hasLocalPassword} />;
}
