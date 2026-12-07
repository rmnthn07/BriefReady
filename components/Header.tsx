"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Plus, Search, X } from "lucide-react";
import { PAGE_META, type NavId } from "@/lib/data";
import { EASE_BEZIER } from "@/lib/timing";
import type { CurrentBuilder } from "@/lib/auth/session";
import type {
  BuilderDashboardClientRow,
  BuilderDashboardProjectRow,
  NotificationFeed,
} from "@/lib/db";

const EVENT_LABEL: Record<string, string> = {
  responses_received: "Client submitted answers",
  changes_requested: "Client requested changes",
  rejected: "Client rejected brief",
  client_approved: "Client approved brief",
  finalised: "Brief reached Final",
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function Header({
  active,
  notifications,
  builder,
}: {
  active: NavId;
  notifications: NotificationFeed;
  builder: CurrentBuilder;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<{
    projects: BuilderDashboardProjectRow[];
    clients: BuilderDashboardClientRow[];
  }>({ projects: [], clients: [] });

  const [bellOpen, setBellOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(notifications.unreadCount);

  const searchRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUnreadCount(notifications.unreadCount);
  }, [notifications.unreadCount]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults({ projects: [], clients: [] });
      setSearchOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchOpen(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as {
            projects?: BuilderDashboardProjectRow[];
            clients?: BuilderDashboardClientRow[];
          };
          setResults({
            projects: data.projects ?? [],
            clients: data.clients ?? [],
          });
        }
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query]);

  async function handleToggleBell() {
    const next = !bellOpen;
    setBellOpen(next);
    if (next && unreadCount > 0) {
      setUnreadCount(0);
      await fetch("/api/notifications/seen", { method: "POST" }).catch(() => {});
    }
  }

  const meta =
    active === "dashboard"
      ? {
          title: `Hello, ${builder.display_name}!`,
          sub: `${builder.email} · Explore your projects and client activity`,
        }
      : PAGE_META[active];

  return (
    <header className="relative z-30 mb-6 flex items-start justify-between gap-4">
      <div data-s className="min-h-[56px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active}
            initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
            animate={{
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              transition: { duration: 0.55, ease: EASE_BEZIER },
            }}
            exit={{
              opacity: 0,
              y: -6,
              filter: "blur(8px)",
              transition: { duration: 0.2 },
            }}
          >
            <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">
              {meta.title}
            </h1>
            <p className="text-[13px] leading-5 text-muted">{meta.sub}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-3">
        {/* Global search pill for projects & clients */}
        <div ref={searchRef} className="relative">
          <div
            data-s
            className="flex h-14 w-[340px] items-center justify-between rounded-full bg-white pl-5 pr-2 shadow-pill"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                if (query.trim()) setSearchOpen(true);
              }}
              placeholder="Search projects or clients..."
              aria-label="Search projects or clients"
              className="w-full bg-transparent pr-2 text-[12px] text-ink outline-none placeholder:text-muted"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
                aria-label="Clear search"
                className="mr-1.5 text-muted hover:text-ink"
              >
                <X size={13} />
              </button>
            ) : null}
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                if (results.projects[0]) {
                  router.push(`/projects/${results.projects[0].project_id}`);
                  setSearchOpen(false);
                } else if (results.clients[0]) {
                  router.push("/clients");
                  setSearchOpen(false);
                }
              }}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white"
              aria-label="Search"
            >
              <Search size={15} />
            </motion.button>
          </div>

          <AnimatePresence>
            {searchOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="absolute right-0 top-16 z-40 w-[340px] rounded-[24px] bg-white p-4 shadow-card"
              >
                {searching ? (
                  <p className="text-[12px] text-muted">Searching...</p>
                ) : results.projects.length === 0 &&
                  results.clients.length === 0 ? (
                  <p className="text-[12px] text-muted">
                    No matching projects or clients.
                  </p>
                ) : (
                  <div className="space-y-3 text-[12px]">
                    {results.projects.length > 0 ? (
                      <div>
                        <div className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted">
                          Projects
                        </div>
                        <ul className="space-y-1">
                          {results.projects.map((p) => (
                            <li key={p.project_id}>
                              <Link
                                href={`/projects/${p.project_id}`}
                                onClick={() => setSearchOpen(false)}
                                className="flex items-center justify-between rounded-xl px-2.5 py-1.5 hover:bg-tray"
                              >
                                <span className="truncate font-semibold">
                                  {p.name}
                                </span>
                                <span className="ml-2 shrink-0 text-[10px] capitalize text-muted">
                                  {p.project_status}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {results.clients.length > 0 ? (
                      <div>
                        <div className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted">
                          Clients
                        </div>
                        <ul className="space-y-1">
                          {results.clients.map((c) => (
                            <li key={c.client_id}>
                              <Link
                                href="/clients"
                                onClick={() => setSearchOpen(false)}
                                className="flex items-center justify-between rounded-xl px-2.5 py-1.5 hover:bg-tray"
                              >
                                <span className="truncate font-semibold">
                                  {c.name}
                                </span>
                                <span className="ml-2 shrink-0 truncate text-[10px] text-muted">
                                  {c.company ?? c.email ?? ""}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Second round button: New project */}
        <motion.button
          data-s
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => router.push("/projects?new=1")}
          title="New project"
          className="grid h-14 w-14 place-items-center rounded-full bg-white shadow-pill"
          aria-label="New project"
        >
          <Plus size={18} strokeWidth={1.8} />
        </motion.button>

        {/* Bell notifications */}
        <div ref={bellRef} className="relative">
          <motion.button
            data-s
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.92 }}
            onClick={handleToggleBell}
            className="relative grid h-14 w-14 place-items-center rounded-full bg-white shadow-pill"
            aria-label="Notifications"
          >
            <Bell size={17} strokeWidth={1.7} />
            {unreadCount > 0 ? (
              <span className="absolute right-3.5 top-3.5 grid h-3.5 min-w-[14px] place-items-center rounded-full bg-[#e5483b] px-0.5 text-[8px] font-bold text-white">
                {unreadCount}
              </span>
            ) : null}
          </motion.button>

          <AnimatePresence>
            {bellOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="absolute right-0 top-16 z-40 w-[320px] rounded-[24px] bg-white p-4 shadow-card"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[13px] font-semibold">
                    Client updates
                  </span>
                  <span className="text-[10px] text-muted">
                    {notifications.items.length} recent
                  </span>
                </div>
                {notifications.items.length === 0 ? (
                  <p className="py-4 text-center text-[12px] text-muted">
                    No client updates yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {notifications.items.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/projects/${item.project_id}`}
                          onClick={() => setBellOpen(false)}
                          className="flex items-center justify-between py-2.5 text-[12px] hover:opacity-80"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-semibold">
                              {EVENT_LABEL[item.event_type] ?? item.event_type}
                            </div>
                            <div className="truncate text-[10px] text-muted">
                              {item.project_name}
                            </div>
                          </div>
                          <span className="shrink-0 text-[10px] text-muted">
                            {formatTime(item.created_at)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
