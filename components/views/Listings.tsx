"use client";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import { Bath, BedDouble, ChevronDown, Home, ListFilter, MapPin, Maximize2, Plus, Search, Star } from "lucide-react";
import Card from "@/components/ui/Card";
import PropertyArt from "@/components/ui/PropertyArt";
import { LISTINGS } from "@/lib/data";
import { useReveal } from "@/lib/useReveal";
import { useRevealed } from "@/lib/RevealContext";
import { cn } from "@/lib/cn";

const TABS = ["On market", "For sale", "For rent", "Starred", "Sold"];

export default function Listings() {
  const ref = useRef<HTMLDivElement>(null);
  const play = useRevealed();
  useReveal(ref, play, 0.1);
  const [tab, setTab] = useState("On market");
  const [stars, setStars] = useState<Set<number>>(new Set(LISTINGS.filter((l) => l.starred).map((l) => l.id)));

  return (
    <div ref={ref} className="space-y-4">
      <Card data-r className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex rounded-2xl bg-tray p-1">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={cn("relative z-10 rounded-xl px-4 py-2 text-[12px] font-medium transition-colors", tab === t ? "text-ink" : "text-muted hover:text-ink")}>
                {tab === t && <motion.span layoutId="listing-tab" className="absolute inset-0 -z-10 rounded-xl bg-white shadow-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {t}
              </button>
            ))}
          </div>
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-2xl bg-tray px-4 py-2.5 text-[12px] text-muted">
            <Search size={14} /> Address, area or ID
          </div>
          <button className="flex items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-[12px] font-semibold text-white transition-transform active:scale-95">
            <Plus size={14} /> New listing
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[{ i: <Home size={13} />, t: "Every type" }, { i: <MapPin size={13} />, t: "All neighbourhoods" }, { i: <ListFilter size={13} />, t: "Newest first" }].map((f) => (
            <button key={f.t} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium transition-colors hover:bg-tray">
              <span className="text-muted">{f.i}</span> {f.t} <ChevronDown size={13} className="text-muted" />
            </button>
          ))}
          <div className="ml-auto text-[12px] text-muted"><b className="text-ink">448</b> homes · average price <b className="text-ink">$681k</b></div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {LISTINGS.map((l) => {
          const starred = stars.has(l.id);
          return (
            <motion.div key={l.id} data-r whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 380, damping: 26 }}>
              <Card className="p-2.5">
                <div className="relative h-[118px] overflow-hidden rounded-[20px]">
                  <PropertyArt kind={l.kind} bg={l.bg} />
                  <span className="absolute left-2 top-2 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-medium backdrop-blur">{l.tag}</span>
                  <button
                    onClick={() => setStars((s) => { const n = new Set(s); n.has(l.id) ? n.delete(l.id) : n.add(l.id); return n; })}
                    className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white/85"
                  >
                    <Star size={12} className={starred ? "fill-[#f0a92c] text-[#f0a92c]" : "text-ink"} />
                  </button>
                </div>
                <div className="px-1.5 pb-1 pt-3">
                  <div className="text-[17px] font-semibold tracking-tight">{l.price}<span className="text-[10px] font-medium text-muted">{l.unit}</span></div>
                  <div className="mt-1 text-[12px] font-semibold">{l.address}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] text-muted"><MapPin size={10} /> {l.hood} · {l.type}</div>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[10px] text-muted">
                    <div className="flex items-center gap-2.5">
                      <span className="flex items-center gap-1"><BedDouble size={11} />{l.beds}</span>
                      <span className="flex items-center gap-1"><Bath size={11} />{l.baths}</span>
                      <span className="flex items-center gap-1"><Maximize2 size={10} />{l.area}</span>
                    </div>
                    <span className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold text-white" style={{ background: l.agent.c }}>{l.agent.i}</span>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
