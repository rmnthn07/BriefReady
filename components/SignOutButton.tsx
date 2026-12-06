"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleLogout}
      className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-[#f1f6fc] transition-colors hover:bg-white/10 disabled:opacity-60"
    >
      {busy ? "Signing out..." : "Sign Out"}
    </button>
  );
}
