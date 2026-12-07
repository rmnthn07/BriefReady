"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { EASE_BEZIER } from "@/lib/timing";
import { cn } from "@/lib/cn";

export interface StageBarDatum {
  label: string;
  v: number;
  hint?: string;
}

const H = 168;

export default function BarChart({
  data,
  play,
  defaultActive = 0,
}: {
  data: StageBarDatum[];
  play: boolean;
  defaultActive?: number;
}) {
  const [active, setActive] = useState(defaultActive);
  const [hover, setHover] = useState<number | null>(null);

  const rawMax = Math.max(0, ...data.map((d) => d.v));
  const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
  const max = step * 4;
  const ticks = [max, step * 3, step * 2, step, 0];

  return (
    <div className="relative flex gap-3 pl-1 pt-3">
      <div
        className="flex w-[32px] flex-col justify-between text-right text-[11px] text-muted"
        style={{ height: H }}
      >
        {ticks.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>

      <div className="relative flex-1">
        {/* gridlines */}
        <div
          className="absolute inset-x-0 top-0 flex flex-col justify-between"
          style={{ height: H }}
        >
          {ticks.map((t) => (
            <div key={t} className="h-px w-full bg-line" />
          ))}
        </div>

        <div
          className="relative flex items-end justify-between gap-4 px-2"
          style={{ height: H }}
        >
          {data.map((d, i) => {
            const h = max > 0 ? (d.v / max) * H : 0;
            const isActive = active === i;
            return (
              <div
                key={d.label}
                className="relative flex h-full flex-1 cursor-pointer items-end justify-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setActive(i)}
              >
                <motion.div
                  className={cn(
                    "w-full max-w-[52px] origin-bottom rounded-[10px]",
                    isActive ? "stripe-bar" : ""
                  )}
                  style={{
                    background: isActive
                      ? undefined
                      : hover === i
                        ? "#c5d1dc"
                        : "#dde3e9",
                  }}
                  initial={{ height: 0 }}
                  animate={{ height: play ? Math.max(h, d.v > 0 ? 8 : 2) : 0 }}
                  transition={{
                    duration: 1,
                    delay: play ? 0.15 + i * 0.07 : 0,
                    ease: EASE_BEZIER,
                  }}
                />
                <AnimatePresence>
                  {isActive && play ? (
                    <motion.div
                      key="tip"
                      initial={{ opacity: 0, y: 8, scale: 0.94 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: {
                          delay: 0.35,
                          duration: 0.4,
                          ease: EASE_BEZIER,
                        },
                      }}
                      exit={{
                        opacity: 0,
                        y: 4,
                        transition: { duration: 0.15 },
                      }}
                      className="pointer-events-none absolute z-10 w-[124px] rounded-lg bg-[#efeee9] px-3 py-1.5 text-center shadow-pill"
                      style={{ bottom: Math.max(h, 8) + 12 }}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-[12px] font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                        {d.v} {d.v === 1 ? "project" : "projects"}
                      </div>
                      <div className="text-[9px] text-muted">
                        {d.hint ?? `${d.label} stage`}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex justify-between px-2 text-[12px] text-muted">
          {data.map((d, i) => (
            <span
              key={d.label}
              className={cn(
                "flex-1 text-center",
                active === i && "font-semibold text-ink"
              )}
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
