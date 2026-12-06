"use client";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Repeat2, Search } from "lucide-react";
import { PAGE_META, type NavId } from "@/lib/data";
import { EASE_BEZIER } from "@/lib/timing";
import type { PublicBuilder } from "@/lib/db";

function getFirstName(builder: PublicBuilder): string {
  const name = builder.display_name?.trim();
  if (name) {
    return name.split(/\s+/)[0];
  }
  return builder.email.split("@")[0] || "Builder";
}

export default function Header({
  active,
  builder,
}: {
  active: NavId;
  builder: PublicBuilder;
}) {
  const meta =
    active === "overview"
      ? {
          title: `Hello, ${getFirstName(builder)}!`,
          sub: `${builder.email} · Explore information and activity about your workspace`,
        }
      : PAGE_META[active];

  return (
    <header className="mb-6 flex items-start justify-between">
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
        <div
          data-s
          className="flex h-14 w-[340px] items-center justify-between rounded-full bg-white pl-6 pr-2 shadow-pill"
        >
          <span className="text-[12px] text-muted">Search Anything...</span>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="grid h-10 w-10 place-items-center rounded-full bg-ink text-white"
            aria-label="search"
          >
            <Search size={15} />
          </motion.button>
        </div>
        <motion.button
          data-s
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.92 }}
          className="grid h-14 w-14 place-items-center rounded-full bg-white shadow-pill"
          aria-label="sync"
        >
          <Repeat2 size={17} strokeWidth={1.7} />
        </motion.button>
        <motion.button
          data-s
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.92 }}
          className="relative grid h-14 w-14 place-items-center rounded-full bg-white shadow-pill"
          aria-label="notifications"
        >
          <Bell size={17} strokeWidth={1.7} />
          <span className="absolute right-3.5 top-3.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[#e5483b] text-[8px] font-bold text-white">
            2
          </span>
        </motion.button>
      </div>
    </header>
  );
}
