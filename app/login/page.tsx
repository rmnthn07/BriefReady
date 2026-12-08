import type { Metadata } from "next";
import { Suspense } from "react";
import "./login.css";
import LoginClient from "@/components/auth/LoginClient";

export const metadata: Metadata = {
  title: "Sign in · BriefReady",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Page() {
  return (
    <main className="min-h-dvh w-full">
      <Suspense fallback={null}>
        <LoginClient />
      </Suspense>
    </main>
  );
}
