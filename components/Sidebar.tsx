"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BarChart3,
  Building2,
  CalendarDays,
  CreditCard,
  KeyRound,
  LayoutGrid,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import Logo from "@/components/Logo";
import type { NavId } from "@/lib/data";
import type { PublicBuilder } from "@/lib/db";
import { cn } from "@/lib/cn";

const NAV: { id: NavId; icon: React.ElementType; dot?: number }[] = [
  { id: "overview", icon: LayoutGrid },
  { id: "listings", icon: CreditCard },
  { id: "analytics", icon: BarChart3 },
  { id: "properties", icon: Building2 },
  { id: "clients", icon: Users },
  { id: "calendar", icon: CalendarDays },
  { id: "rentals", icon: KeyRound, dot: 1 },
];

function getInitials(builder: PublicBuilder): string {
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
  icon: Icon,
  dot,
  active,
  onNav,
}: {
  id: NavId;
  icon: React.ElementType;
  dot?: number;
  active: boolean;
  onNav: (id: NavId) => void;
}) {
  return (
    <button
      data-nav={id}
      onClick={() => onNav(id)}
      aria-label={id}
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
      {dot ? (
        <span className="absolute right-1 top-1 z-20 grid h-3.5 w-3.5 place-items-center rounded-full bg-[#e5483b] text-[8px] font-bold text-white">
          {dot}
        </span>
      ) : null}
    </button>
  );
}

export default function Sidebar({
  active,
  onNav,
  builder,
}: {
  active: NavId;
  onNav: (id: NavId) => void;
  builder: PublicBuilder;
}) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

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
      <div
        id="logo-slot"
        className="mb-4 h-11 w-11 text-[#1e3b2b]"
        style={{ opacity: 0 }}
      >
        <Logo size={44} />
      </div>

      <div
        data-s
        className="flex w-full flex-1 flex-col items-center justify-between rounded-full bg-white/85 py-3 shadow-pill"
      >
        <div className="flex flex-col items-center gap-1.5">
          {NAV.map((n) => (
            <NavButton
              key={n.id}
              {...n}
              active={active === n.id}
              onNav={onNav}
            />
          ))}
        </div>
        <div className="flex flex-col items-center gap-1.5 text-[#55554f]">
          <button
            className="grid h-10 w-10 place-items-center rounded-full transition-colors hover:text-ink"
            aria-label="settings"
          >
            <Settings size={17} strokeWidth={1.7} />
          </button>
          <button
            className="grid h-9 w-9 place-items-center rounded-full text-[13px] font-medium transition-colors hover:text-ink"
            aria-label="help"
          >
            ?
          </button>
        </div>
      </div>

      <div data-s className="mt-3 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title="Sign out"
          className="grid h-9 w-9 place-items-center rounded-full text-[#55554f] transition-colors hover:text-ink disabled:opacity-50"
          aria-label="log out"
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
