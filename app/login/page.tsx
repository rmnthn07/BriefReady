import { Suspense } from "react";
import Background from "@/components/Background";
import AuthCard from "@/components/AuthCard";

export default function Page() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden p-3 sm:p-6">
      <Background />
      <Suspense fallback={null}>
        <AuthCard />
      </Suspense>
    </main>
  );
}
