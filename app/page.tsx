import { redirect } from "next/navigation";
import { getAuthenticatedBuilder } from "@/lib/auth/session";
import SignOutButton from "@/components/SignOutButton";

export default async function HomePage() {
  const builder = await getAuthenticatedBuilder();
  if (!builder) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#02050a] p-6 text-[#f1f6fc]">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08101e] p-8">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          BriefReady
        </h1>
        <p className="mt-2 text-sm text-[#9bb7d4]">
          Signed in as{" "}
          <span className="font-medium text-[#f1f6fc]">
            {builder.display_name}
          </span>{" "}
          ({builder.email})
        </p>
        <div className="mt-6">
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
