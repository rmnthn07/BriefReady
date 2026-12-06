"use client";
import { useRef } from "react";
import { ChevronDown, Ellipsis, Home, ReceiptText, ShoppingBag, ArrowUpRight, Calendar } from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import BarChart from "@/components/charts/BarChart";
import Donut from "@/components/charts/Donut";
import { COST, MAINTENANCE, TRANSACTIONS, WEEK } from "@/lib/data";
import { useReveal } from "@/lib/useReveal";
import { useRevealed } from "@/lib/RevealContext";

function Stat({ icon, tint, label, to, prefix, suffix, delta, prev, play }: {
  icon: React.ReactNode; tint: string; label: string; to: number; prefix?: string; suffix?: string; delta: string; prev: string; play: boolean;
}) {
  return (
    <Card data-r className="p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: tint }}>
            {icon}
          </span>
          <span className="text-[15px] font-semibold">{label}</span>
        </div>
        <button className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted transition-colors hover:bg-tray">
          <Ellipsis size={15} />
        </button>
      </div>
      <div className="mt-5 flex items-end gap-3">
        <CountUp to={to} start={play} prefix={prefix} suffix={suffix} delay={0.3} className="text-[32px] font-semibold leading-none tracking-tight" />
        <span className="mb-0.5 flex items-center gap-0.5 rounded-md bg-[#dff0e4] px-1.5 py-0.5 text-[11px] font-semibold text-[#2f7a4d]">
          <ArrowUpRight size={11} /> {delta}
        </span>
        <span className="mb-0.5 text-[11px] text-muted">Last month total {prev}</span>
      </div>
    </Card>
  );
}

export default function Overview() {
  const ref = useRef<HTMLDivElement>(null);
  const play = useRevealed();
  useReveal(ref, play, 0.1);

  return (
    <div ref={ref} className="grid grid-cols-3 gap-5">
      <Stat play={play} tint="#e9efe9" icon={<Home size={17} className="text-forest" />} label="Total Property" to={1520} delta="6.8%" prev="1,423" />
      <Stat play={play} tint="#ece9f6" icon={<ReceiptText size={17} className="text-[#6b63b5]" />} label="Number of Sales" to={344} delta="14%" prev="302" />
      <Stat play={play} tint="#f7ecd2" icon={<ShoppingBag size={17} className="text-[#b8872b]" />} label="Total Sales" to={386} prefix="$" suffix="k" delta="16%" prev="$333k" />

      <Card data-r className="col-span-2 p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[15px] font-semibold">Report Sales</div>
            <div className="text-[11px] text-muted">$82.2k on an average week</div>
          </div>
          <button className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium transition-colors hover:bg-tray">
            <Calendar size={13} className="text-muted" /> Weekday <ChevronDown size={13} className="text-muted" />
          </button>
        </div>
        <BarChart data={WEEK} play={play} />
      </Card>

      <Card data-r className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-semibold">Cost Breakdown</span>
          <button className="text-[12px] text-muted hover:text-ink">See Detail</button>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <div className="-ml-2 scale-[.88]">
            <Donut segments={COST} total={122090} play={play} />
          </div>
          <ul className="space-y-3 text-[12px]">
            {COST.map((c) => (
              <li key={c.label} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                {c.label}
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card data-r className="col-span-1 p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[15px] font-semibold">Last Transaction</span>
          <button className="text-[12px] text-muted hover:text-ink">See All</button>
        </div>
        <ul className="divide-y divide-line">
          {TRANSACTIONS.map((t) => (
            <li key={t.name} className="flex items-center justify-between py-3 text-[13px]">
              <div>
                <div className="font-semibold">{t.name}</div>
                <div className="text-[11px] text-muted">{t.date}</div>
              </div>
              <span className={t.up ? "font-semibold text-[#2f7a4d]" : "font-semibold text-[#b4503e]"}>{t.amount}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card data-r className="col-span-2 p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[15px] font-semibold">Maintenance Request</span>
          <button className="text-[12px] text-muted hover:text-ink">See All</button>
        </div>
        <ul className="divide-y divide-line">
          {MAINTENANCE.map((m) => (
            <li key={m.name} className="flex items-center justify-between py-3 text-[13px]">
              <div>
                <div className="font-semibold">{m.name}</div>
                <div className="text-[11px] text-muted">{m.place}</div>
              </div>
              <span className="rounded-full bg-tray px-3 py-1 text-[11px] font-medium">{m.status}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
