"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ChevronDown, Download, Home, MapPin } from "lucide-react";
import Card from "@/components/ui/Card";
import CountUp from "@/components/ui/CountUp";
import { HOODS, STATUS, TABLE } from "@/lib/data";
import { useReveal } from "@/lib/useReveal";
import { useRevealed } from "@/lib/RevealContext";

const TOTAL = STATUS.reduce((a, s) => a + s.n, 0);

export default function Properties() {
  const ref = useRef<HTMLDivElement>(null);
  const play = useRevealed();
  useReveal(ref, play, 0.1);

  useEffect(() => {
    if (!play || !ref.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-seg]", { scaleX: 0 }, { scaleX: 1, transformOrigin: "left center", duration: 1, ease: "power3.out", stagger: 0.12, delay: 0.5 });
      gsap.fromTo("[data-prog]", { scaleX: 0 }, { scaleX: 1, transformOrigin: "left center", duration: 0.9, ease: "power3.out", stagger: 0.06, delay: 0.7 });
    }, ref);
    return () => ctx.revert();
  }, [play]);

  return (
    <div ref={ref} className="space-y-4">
      <Card data-r className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[15px] font-semibold">Where the portfolio stands</div>
            <div className="text-[11px] text-muted">Tap a status to filter the table</div>
          </div>
          <div className="text-[17px] font-semibold"><CountUp to={TOTAL} start={play} delay={0.4} suffix=" homes" /></div>
        </div>
        <div className="mt-4 flex gap-1.5">
          {STATUS.map((s) => (
            <div key={s.label} data-seg className="h-3.5 rounded-full" style={{ background: s.color, flex: s.n }} />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS.map((s) => (
            <button key={s.label} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[11px] transition-colors hover:bg-tray">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label} <b>{s.n}</b>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {HOODS.map((h) => (
          <Card key={h.name} data-r className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] text-muted"><MapPin size={11} /> {h.name}</div>
            <div className="mt-2 text-[22px] font-semibold leading-none tracking-tight">
              <CountUp to={h.homes} start={play} delay={0.5} /> <span className="text-[11px] font-medium text-muted">homes</span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-tray">
                <div data-prog className="h-full rounded-full bg-forest" style={{ width: `${h.let}%` }} />
              </div>
              <span className="text-[10px] text-muted">{h.let}% let</span>
            </div>
            <div className="mt-2 text-[10px] text-muted">Avg. price {h.price}</div>
          </Card>
        ))}
      </div>

      <Card data-r className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[15px] font-semibold">All properties</div>
            <div className="text-[11px] text-muted">1,520 shown</div>
          </div>
          <div className="flex gap-2">
            <button className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium hover:bg-tray"><Home size={13} className="text-muted" /> Every type <ChevronDown size={13} className="text-muted" /></button>
            <button className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium hover:bg-tray"><Download size={13} className="text-muted" /> CSV</button>
          </div>
        </div>
        <table className="mt-3 w-full text-left text-[12px]">
          <thead className="text-[10px] text-muted">
            <tr className="border-b border-line">
              {["Property", "Type", "Status", "Price / rent", "Size", "Agent", "Added"].map((c) => <th key={c} className="pb-2 font-medium">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {TABLE.map((r) => (
              <tr key={r.name} className="border-b border-line/70 transition-colors last:border-0 hover:bg-tray/60">
                <td className="py-3">
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-[10px] text-muted">{r.sub}</div>
                </td>
                <td>{r.type}</td>
                <td><span className="rounded-full bg-[#e6e3f3] px-2.5 py-1 text-[10px] font-medium text-[#5d56a0]">{r.status}</span></td>
                <td className="font-semibold">{r.price}<span className="text-[10px] font-normal text-muted">{r.unit}</span></td>
                <td>{r.size}</td>
                <td><span className="flex items-center gap-1.5"><span className="h-5 w-5 rounded-full bg-forest/80" />{r.agent}</span></td>
                <td className="text-muted">{r.added}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
