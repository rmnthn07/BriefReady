"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BarChart3,
  Building2,
  ChevronLeft,
  ChevronRight,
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
  { id: "insights", label: "Analytics", icon: BarChart3 },
  { id: "requirements", label: "Workspace", icon: Building2 },
  { id: "clients", label: "Clients", icon: Users },
  { id: "approvals", label: "Access", icon: KeyRound },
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

function SidebarTooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-[12px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  );
}

function NavButton({
  id,
  label,
  icon: Icon,
  badge,
  active,
  isCollapsed,
}: {
  id: NavId;
  label: string;
  icon: React.ElementType;
  badge?: number;
  active: boolean;
  isCollapsed: boolean;
}) {
  return (
    <Link
      href={NAV_ROUTES[id]}
      data-nav={id}
      aria-label={label}
      className="group relative flex h-11 w-full items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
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
          "relative z-10 grid h-11 w-11 shrink-0 place-items-center transition-colors",
          active ? "text-white" : "text-[#55554f] group-hover:text-ink"
        )}
      >
        <Icon size={18} strokeWidth={1.7} />
      </motion.span>
      <span
        className={cn(
          "relative z-10 overflow-hidden whitespace-nowrap text-[13.5px] font-medium transition-[opacity,max-width] duration-200 ease-out",
          active ? "text-white" : "text-[#55554f] group-hover:text-ink",
          isCollapsed ? "max-w-0 opacity-0" : "max-w-[140px] pr-3 opacity-100"
        )}
      >
        {label}
      </span>
      {badge && badge > 0 ? (
        <span
          className={cn(
            "z-20 grid h-3.5 min-w-[14px] place-items-center rounded-full bg-[#e5483b] px-0.5 text-[8px] font-bold text-white",
            isCollapsed ? "absolute right-1 top-1" : "ml-auto mr-3 shrink-0"
          )}
        >
          {badge}
        </span>
      ) : null}
      {isCollapsed && <SidebarTooltip label={label} />}
    </Link>
  );
}

export default function Sidebar({
  active,
  approvalsCount,
  builder,
  isCollapsed,
  onToggle,
}: {
  active: NavId;
  approvalsCount: number;
  builder: CurrentBuilder;
  isCollapsed: boolean;
  onToggle: () => void;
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
    <div
      className={cn(
        "relative shrink-0 transition-[width] duration-200 ease-out",
        isCollapsed ? "w-16" : "w-16 md:w-[220px]"
      )}
    >
      {!isCollapsed && (
        <div
          aria-hidden="true"
          onClick={onToggle}
          className="fixed inset-0 z-40 bg-ink/15 md:hidden"
        />
      )}
      <aside
        className={cn(
          "flex h-[calc(100vh-2.5rem-12px)] flex-col items-stretch self-start transition-[width] duration-200 ease-out",
          isCollapsed
            ? "sticky top-5 w-16"
            : "fixed left-6 top-5 z-50 w-[220px] md:sticky md:left-auto md:z-auto"
        )}
      >
        {/* the intro logo lands exactly here */}
        <Link
          href="/"
          id="logo-slot"
          aria-label="BriefReady Dashboard"
          className="mb-4 ml-2.5 flex h-11 items-center text-[#1e3a5f]"
          style={{ opacity: 0 }}
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center">
            <Logo size={44} />
          </span>
          <span
            className={cn(
              "overflow-hidden whitespace-nowrap font-display text-[17px] font-semibold tracking-tight text-[#1e3a5f] transition-[opacity,max-width,margin] duration-200 ease-out",
              isCollapsed ? "ml-0 max-w-0 opacity-0" : "ml-2.5 max-w-[140px] opacity-100"
            )}
          >
            BriefReady
          </span>
        </Link>

        <div
          data-s
          className={cn(
            "relative flex w-full flex-1 flex-col items-stretch justify-between bg-white/85 px-2.5 py-3 shadow-pill transition-[border-radius] duration-200 ease-out",
            isCollapsed ? "rounded-[32px]" : "rounded-[28px]"
          )}
        >
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="absolute -right-3 top-4 z-30 grid h-6 w-6 place-items-center rounded-full border border-line bg-white text-[#55554f] shadow-pill transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          <div className="flex flex-col gap-1.5">
            {NAV.map((n) => (
              <NavButton
                key={n.id}
                {...n}
                badge={n.id === "approvals" ? approvalsCount : undefined}
                active={resolvedActive === n.id}
                isCollapsed={isCollapsed}
              />
            ))}
          </div>
          <div className="flex flex-col gap-1.5 text-[#55554f]">
            <Link
              href={NAV_ROUTES.settings}
              aria-label="Settings"
              className={cn(
                "group relative flex h-11 w-full items-center rounded-full transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                resolvedActive === "settings" && "bg-ink text-white hover:text-white"
              )}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center">
                <Settings size={17} strokeWidth={1.7} />
              </span>
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap text-[13.5px] font-medium transition-[opacity,max-width] duration-200 ease-out",
                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[140px] pr-3 opacity-100"
                )}
              >
                Settings
              </span>
              {isCollapsed && <SidebarTooltip label="Settings" />}
            </Link>
            <Link
              href={NAV_ROUTES.help}
              aria-label="Help"
              className={cn(
                "group relative flex h-11 w-full items-center rounded-full text-[13px] font-medium transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                resolvedActive === "help" && "bg-ink text-white hover:text-white"
              )}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center">?</span>
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap text-[13.5px] font-medium transition-[opacity,max-width] duration-200 ease-out",
                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[140px] pr-3 opacity-100"
                )}
              >
                Help
              </span>
              {isCollapsed && <SidebarTooltip label="Help" />}
            </Link>
          </div>
        </div>

        <div
          data-s
          className="mt-3 flex flex-col items-stretch gap-3 px-2.5"
        >
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="group relative flex h-9 w-full items-center rounded-full text-[#55554f] transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-50"
            aria-label="Log out"
          >
            <span className="grid h-9 w-11 shrink-0 place-items-center">
              <LogOut size={17} strokeWidth={1.7} />
            </span>
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap text-[13.5px] font-medium transition-[opacity,max-width] duration-200 ease-out",
                isCollapsed ? "max-w-0 opacity-0" : "max-w-[140px] pr-3 opacity-100"
              )}
            >
              Log out
            </span>
            {isCollapsed && <SidebarTooltip label="Log out" />}
          </button>
          <div className="flex items-center">
            <span className="grid h-9 w-11 shrink-0 place-items-center">
              <span
                title={`${builder.display_name} (${builder.email})`}
                className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#c98b62] to-[#6a4a3a] text-[11px] font-semibold text-white"
              >
                {getInitials(builder)}
              </span>
            </span>
            <span
              className={cn(
                "overflow-hidden truncate whitespace-nowrap text-[13px] font-medium text-ink transition-[opacity,max-width] duration-200 ease-out",
                isCollapsed ? "max-w-0 opacity-0" : "max-w-[140px] opacity-100"
              )}
            >
              {builder.display_name || builder.email}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
