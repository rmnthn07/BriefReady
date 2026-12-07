"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import Card from "@/components/ui/Card";
import type { CurrentBuilder } from "@/lib/auth/session";

export default function SettingsView({
  builder,
  hasLocalPassword,
}: {
  builder: CurrentBuilder;
  hasLocalPassword: boolean;
}) {
  const router = useRouter();

  const [displayName, setDisplayName] = useState(builder.display_name);
  const [email, setEmail] = useState(builder.email);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [revokingAll, setRevokingAll] = useState(false);
  const [sessionErr, setSessionErr] = useState<string | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (profileBusy) return;
    setProfileBusy(true);
    setProfileMsg(null);
    setProfileErr(null);

    try {
      const res = await fetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProfileErr(data.error ?? "Unable to save profile.");
        return;
      }
      setProfileMsg("Profile updated");
      router.refresh();
    } catch {
      setProfileErr("Network error while saving profile.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    setPwBusy(true);
    setPwMsg(null);
    setPwErr(null);

    try {
      const res = await fetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPwErr(data.error ?? "Unable to update password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg("Password updated");
    } catch {
      setPwErr("Network error while updating password.");
    } finally {
      setPwBusy(false);
    }
  }

  async function handleLogoutAll() {
    if (revokingAll) return;
    setRevokingAll(true);
    setSessionErr(null);

    try {
      const res = await fetch("/api/auth/logout-all", { method: "POST" });
      if (!res.ok) {
        setSessionErr("Unable to sign out of all sessions.");
        setRevokingAll(false);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setSessionErr("Network error while signing out.");
      setRevokingAll(false);
    }
  }

  return (
    <Card className="max-w-xl p-6">
      <form onSubmit={handleSaveProfile} className="space-y-3.5">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Profile</h2>
          <p className="text-[11px] text-muted">
            Your builder name and sign-in email.
          </p>
        </div>

        <label className="block">
          <span className="text-[11px] font-medium text-muted">
            Display name
          </span>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-muted">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
          />
        </label>

        {profileErr ? (
          <p className="text-[11px] font-medium text-[#b4503e]">{profileErr}</p>
        ) : profileMsg ? (
          <p className="text-[11px] font-medium text-[#2f7a4d]">{profileMsg}</p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={profileBusy}
            className="rounded-xl bg-ink px-4 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {profileBusy ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>

      <div className="my-6 h-px bg-line" />

      <form onSubmit={handleChangePassword} className="space-y-3.5">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">
            Change password
          </h2>
          <p className="text-[11px] text-muted">
            {hasLocalPassword
              ? "Enter your current password and a new password (min. 8 chars)."
              : "Signed in with Google — set a password to also sign in with email."}
          </p>
        </div>

        {hasLocalPassword ? (
          <label className="block">
            <span className="text-[11px] font-medium text-muted">
              Current password
            </span>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
            />
          </label>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-medium text-muted">
              New password
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-muted">
              Confirm password
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
            />
          </label>
        </div>

        {pwErr ? (
          <p className="text-[11px] font-medium text-[#b4503e]">{pwErr}</p>
        ) : pwMsg ? (
          <p className="text-[11px] font-medium text-[#2f7a4d]">{pwMsg}</p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pwBusy}
            className="rounded-xl border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink transition-colors hover:bg-tray disabled:opacity-50"
          >
            {pwBusy ? "Updating..." : "Update password"}
          </button>
        </div>
      </form>

      <div className="my-6 h-px bg-line" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Sessions</h2>
          <p className="text-[11px] text-muted">
            Revoke all active builder sessions across every device.
          </p>
          {sessionErr ? (
            <p className="mt-1 text-[11px] font-medium text-[#b4503e]">
              {sessionErr}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleLogoutAll}
          disabled={revokingAll}
          className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-[12px] font-medium text-[#b4503e] transition-colors hover:bg-[#f6dfdc]/40 disabled:opacity-50"
        >
          <LogOut size={13} />
          {revokingAll ? "Signing out..." : "Sign out of all sessions"}
        </button>
      </div>
    </Card>
  );
}
