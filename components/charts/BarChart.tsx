"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { EASE_BEZIER } from "@/lib/timing";
import { cn } from "@/lib/cn";

interface Datum { day: string; v: number }

const TICKS = [20000, 15000, 10000, 5000, 0];
const H = 168;
const MAX = 20000;
const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BarChart({ data, play, defaultActive = 5 }: { data: Datum[]; play: boolean; defaultActive?: number }) {
  const [active, setActive] = useState(defaultActive);
  const [hover, setHover] = useState<number | null>(null);

  return (
    <div className="relative flex gap-3 pl-1 pt-3">
      <div className="flex w-[52px] flex-col justify-between text-right text-[11px] text-muted" style={{ height: H }}>
        {TICKS.map((t) => (
          <span key={t}>${t.toLocaleString("en-US")}</span>
        ))}
      </div>

      <div className="relative flex-1">
        {/* gridlines */}
        <div className="absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: H }}>
          {TICKS.map((t) => (
            <div key={t} className="h-px w-full bg-line" />
          ))}
        </div>

        <div className="relative flex items-end justify-between gap-4 px-2" style={{ height: H }}>
          {data.map((d, i) => {
            const h = (d.v / MAX) * H;
            const isActive = active === i;
            return (
              <div
                key={d.day}
                className="relative flex h-full flex-1 cursor-pointer items-end justify-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setActive(i)}
              >
                <motion.div
                  className={cn("w-full max-w-[52px] rounded-[10px] origin-bottom", isActive ? "stripe-bar" : "")}
                  style={{ background: isActive ? undefined : hover === i ? "#c7d0c5" : "#dde1da" }}
                  initial={{ height: 0 }}
                  animate={{ height: play ? h : 0 }}
                  transition={{ duration: 1, delay: play ? 0.15 + i * 0.07 : 0, ease: EASE_BEZIER }}
                />
                <AnimatePresence>
                  {isActive && play && (
                    <motion.div
                      key="tip"
                      initial={{ opacity: 0, y: 8, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: 0.9, duration: 0.45, ease: EASE_BEZIER } }}
                      exit={{ opacity: 0, y: 4, transition: { duration: 0.15 } }}
                      className="pointer-events-none absolute z-10 w-[132px] rounded-lg bg-[#efeee9] px-3 py-1.5 text-center shadow-pill"
                      style={{ bottom: h + 14 }}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-[12px] font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                        {money(d.v)}
                      </div>
                      <div className="text-[9px] text-muted">Avg. {({ Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as Record<string, string>)[d.day]} · last 12 weeks</div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex justify-between px-2 text-[12px] text-muted">
          {data.map((d, i) => (
            <span key={d.day} className={cn("flex-1 text-center", active === i && "font-semibold text-ink")}>
              {d.day}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
