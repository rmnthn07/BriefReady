import type { Metadata } from "next";
import HelpView from "@/components/views/HelpView";

export const metadata: Metadata = {
  title: "Help · BriefReady",
};

export default function HelpPage() {
  return <HelpView />;
}
