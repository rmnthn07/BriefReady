"use client";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Download } from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import AreaChart from "@/components/charts/AreaChart";
import { COSTS, MONTHS, REVENUE } from "@/lib/data";
import { useReveal } from "@/lib/useReveal";
import { useRevealed } from "@/lib/RevealContext";
import { cn } from "@/lib/cn";
import { EASE_BEZIER } from "@/lib/timing";

const RANGES = ["1 month", "12 months", "24 months"];

export default function Analytics() {
  const ref = useRef<HTMLDivElement>(null);
  const play = useRevealed();
  useReveal(ref, play, 0.1);
  const [range, setRange] = useState("12 months");

  const kpis = [
    { label: "Revenue", node: <CountUp to={2534} prefix="$" suffix="k" start={play} delay={0.4} /> , sub: "+12.4% vs last year" },
    { label: "Deals closed", node: <CountUp to={344} start={play} delay={0.4} />, sub: "+14% vs last year" },
    { label: "Avg. days on market", node: <CountUp to={21} start={play} delay={0.4} />, sub: "−3 days" },
  ];

  return (
    <div ref={ref} className="space-y-4">
      <div data-r className="flex items-center justify-between">
        <div className="relative flex rounded-2xl bg-white/70 p-1 shadow-pill">
          {RANGES.map((r) => (
            <button key={r} onClick={() => setRange(r)} className={cn("relative z-10 rounded-xl px-4 py-2 text-[12px] font-medium", range === r ? "text-ink" : "text-muted")}>
              {range === r && <motion.span layoutId="range" className="absolute inset-0 -z-10 rounded-xl bg-white shadow-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              {r}
            </button>
          ))}
        </div>
        <button className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[12px] font-semibold shadow-pill"><Download size={13} /> Export CSV</button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Card key={k.label} data-r className="p-5">
            <div className="text-[11px] text-muted">{k.label}</div>
            <div className="mt-2 text-[28px] font-semibold leading-none tracking-tight">{k.node}</div>
            <div className="mt-2 text-[11px] text-[#2f7a4d]">{k.sub}</div>
          </Card>
        ))}
        <Card data-r className="flex items-center gap-4 p-5">
          <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
            <circle cx="32" cy="32" r="26" fill="none" stroke="#eeede9" strokeWidth="8" />
            <motion.circle
              cx="32" cy="32" r="26" fill="none" stroke="#2f5d45" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 26}
              initial={{ strokeDashoffset: 2 * Math.PI * 26 }}
              animate={{ strokeDashoffset: play ? 2 * Math.PI * 26 * 0.25 : 2 * Math.PI * 26 }}
              transition={{ duration: 1.3, delay: 0.5, ease: EASE_BEZIER }}
            />
          </svg>
          <div>
            <div className="text-[22px] font-semibold"><CountUp to={75} suffix="%" start={play} delay={0.5} /></div>
            <div className="text-[11px] text-muted">Occupancy</div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card data-r className="col-span-2 p-5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="text-[15px] font-semibold">Revenue vs costs</div>
              <div className="text-[11px] text-muted">Monthly, in thousands</div>
            </div>
            <div className="flex gap-4 text-[11px]">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-forest" /> Revenue</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-lilac" /> Costs</span>
            </div>
          </div>
          <AreaChart a={REVENUE} b={COSTS} labels={MONTHS} play={play} />
        </Card>
        <Card data-r className="p-5">
          <div className="text-[15px] font-semibold">Where the money goes</div>
          <ul className="mt-4 space-y-4">
            {[["Maintenance", 62, "#86bd96"], ["Repairs", 18, "#e8d6a0"], ["Taxes", 12, "#bccddb"], ["Savings", 8, "#a9a3d8"]].map(([n, p, c]) => (
              <li key={n as string}>
                <div className="mb-1.5 flex justify-between text-[12px]"><span>{n}</span><b>{p}%</b></div>
                <div className="h-2 overflow-hidden rounded-full bg-tray">
                  <motion.div className="h-full rounded-full" style={{ background: c as string }} initial={{ width: 0 }} animate={{ width: play ? `${p}%` : 0 }} transition={{ duration: 1, delay: 0.6, ease: EASE_BEZIER }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
