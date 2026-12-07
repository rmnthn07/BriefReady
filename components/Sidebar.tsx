"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BarChart3,
  Building2,
  CreditCard,
  KeyRound,
  LayoutGrid,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import Logo from "@/components/Logo";
import {
  NAV_ROUTES,
  resolveNavFromPathname,
  type NavId,
} from "@/lib/data";
import type { CurrentBuilder } from "@/lib/auth/session";
import { cn } from "@/lib/cn";

const NAV: { id: NavId; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
  { id: "projects", label: "Projects", icon: CreditCard },
  { id: "insights", label: "Insights", icon: BarChart3 },
  { id: "requirements", label: "Requirements", icon: Building2 },
  { id: "clients", label: "Clients", icon: Users },
  { id: "approvals", label: "Approvals", icon: KeyRound },
];

function getInitials(builder: CurrentBuilder): string {
  const parts = builder.display_name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return builder.email.slice(0, 2).toUpperCase();
}

function NavButton({
  id,
  label,
  icon: Icon,
  badge,
  active,
}: {
  id: NavId;
  label: string;
  icon: React.ElementType;
  badge?: number;
  active: boolean;
}) {
  return (
    <Link
      href={NAV_ROUTES[id]}
      data-nav={id}
      aria-label={label}
      title={label}
      className="group relative grid h-11 w-11 place-items-center rounded-full"
    >
      {active && (
        <motion.span
          layoutId="nav-pill"
          className="absolute inset-0 rounded-full bg-ink"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <motion.span
        whileHover={{ scale: 1.14 }}
        whileTap={{ scale: 0.9 }}
        className={cn(
          "relative z-10 transition-colors",
          active ? "text-white" : "text-[#55554f] group-hover:text-ink"
        )}
      >
        <Icon size={18} strokeWidth={1.7} />
      </motion.span>
      {badge && badge > 0 ? (
        <span className="absolute right-1 top-1 z-20 grid h-3.5 min-w-[14px] place-items-center rounded-full bg-[#e5483b] px-0.5 text-[8px] font-bold text-white">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export default function Sidebar({
  active,
  approvalsCount,
  builder,
}: {
  active: NavId;
  approvalsCount: number;
  builder: CurrentBuilder;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const resolvedActive = resolveNavFromPathname(pathname) ?? active;

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="sticky top-5 flex h-[calc(100vh-2.5rem-12px)] w-14 shrink-0 flex-col items-center self-start">
      {/* the intro logo lands exactly here */}
      <Link
        href="/"
        id="logo-slot"
        aria-label="BriefReady Dashboard"
        className="mb-4 h-11 w-11 text-[#1e3a5f]"
        style={{ opacity: 0 }}
      >
        <Logo size={44} />
      </Link>

      <div
        data-s
        className="flex w-full flex-1 flex-col items-center justify-between rounded-full bg-white/85 py-3 shadow-pill"
      >
        <div className="flex flex-col items-center gap-1.5">
          {NAV.map((n) => (
            <NavButton
              key={n.id}
              {...n}
              badge={n.id === "approvals" ? approvalsCount : undefined}
              active={resolvedActive === n.id}
            />
          ))}
        </div>
        <div className="flex flex-col items-center gap-1.5 text-[#55554f]">
          <Link
            href={NAV_ROUTES.settings}
            aria-label="Settings"
            title="Settings"
            className={cn(
              "grid h-10 w-10 place-items-center rounded-full transition-colors hover:text-ink",
              resolvedActive === "settings" && "bg-ink text-white hover:text-white"
            )}
          >
            <Settings size={17} strokeWidth={1.7} />
          </Link>
          <Link
            href={NAV_ROUTES.help}
            aria-label="Help"
            title="Help"
            className={cn(
              "grid h-9 w-9 place-items-center rounded-full text-[13px] font-medium transition-colors hover:text-ink",
              resolvedActive === "help" && "bg-ink text-white hover:text-white"
            )}
          >
            ?
          </Link>
        </div>
      </div>

      <div data-s className="mt-3 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title="Log out"
          className="grid h-9 w-9 place-items-center rounded-full text-[#55554f] transition-colors hover:text-ink disabled:opacity-50"
          aria-label="Log out"
        >
          <LogOut size={17} strokeWidth={1.7} />
        </button>
        <span
          title={`${builder.display_name} (${builder.email})`}
          className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#c98b62] to-[#6a4a3a] text-[11px] font-semibold text-white"
        >
          {getInitials(builder)}
        </span>
      </div>
    </aside>
  );
}
