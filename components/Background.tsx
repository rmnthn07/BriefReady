"use client";
import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

const chrome = (id: string, a: string, b: string, c: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient>
);

/** Procedural dark-chrome + neon-blue ribbon backdrop (no image assets). */
export default function Background() {
  const ref = useRef<SVGSVGElement>(null);
  useGSAP(() => {
    gsap.utils.toArray<SVGGElement>(".drift").forEach((g, i) =>
      gsap.to(g, { x: (i % 2 ? -1 : 1) * (18 + i * 6), y: (i % 2 ? 1 : -1) * (10 + i * 4), duration: 7 + i * 1.5, ease: "sine.inOut", repeat: -1, yoyo: true }));
    gsap.fromTo(".neon", { opacity: 0 }, { opacity: 1, duration: 1.6, stagger: 0.1, ease: "power2.out" });
  }, { scope: ref });

  return (
    <div className="absolute inset-0 -z-0 bg-[#02050a]">
      <svg ref={ref} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          {chrome("c1", "#05080d", "#2c3440", "#06090e")}{chrome("c2", "#0a0e14", "#4a5563", "#080b10")}{chrome("c3", "#03060a", "#1c232d", "#05080c")}
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter>
          <filter id="soft"><feGaussianBlur stdDeviation="2.2" /></filter>
          <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#0ea5e9" stopOpacity=".45" /><stop offset="1" stopColor="#0ea5e9" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx="1100" cy="420" rx="620" ry="320" fill="url(#halo)" />
        <ellipse cx="300" cy="330" rx="420" ry="220" fill="url(#halo)" opacity=".55" />
        <g className="drift">
          <path d="M-100 1020 C 250 640, 700 760, 1050 560 S 1500 420, 1750 520 L1750 1100 L-100 1100Z" fill="url(#c2)" />
          <path d="M-100 860 C 300 560, 640 700, 980 500 S 1480 330, 1750 380 L1750 640 C1450 560, 1100 700, 760 860 S 200 900, -100 1000Z" fill="url(#c1)" opacity=".9" />
        </g>
        <g className="drift">
          <path d="M-120 140 C 250 260, 420 520, 820 640 S 1300 840, 1750 760 L1750 900 C1300 980, 900 840, 520 700 S -40 360, -120 260Z" fill="url(#c3)" />
          <path d="M900 -40 C 1050 180, 1280 220, 1750 90 L1750 -40Z" fill="url(#c1)" />
        </g>
        {/* neon edges */}
        <g className="drift" fill="none" strokeLinecap="round">
          <g className="neon"><path d="M-100 150 C 240 270, 420 530, 820 650 S 1300 850, 1750 770" stroke="#0ea5e9" strokeWidth="14" filter="url(#glow)" opacity=".7" /><path d="M-100 150 C 240 270, 420 530, 820 650 S 1300 850, 1750 770" stroke="#7dd3fc" strokeWidth="2.2" filter="url(#soft)" /></g>
          <g className="neon"><path d="M-100 1000 C 300 700, 650 780, 1000 590 S 1500 440, 1750 540" stroke="#38bdf8" strokeWidth="10" filter="url(#glow)" opacity=".55" /><path d="M-100 1000 C 300 700, 650 780, 1000 590 S 1500 440, 1750 540" stroke="#bae6fd" strokeWidth="1.6" filter="url(#soft)" opacity=".9" /></g>
          <g className="neon"><path d="M880 -20 C 1040 200, 1290 240, 1750 110" stroke="#0ea5e9" strokeWidth="12" filter="url(#glow)" opacity=".7" /><path d="M880 -20 C 1040 200, 1290 240, 1750 110" stroke="#7dd3fc" strokeWidth="2" filter="url(#soft)" /></g>
          <g className="neon"><path d="M-60 -10 L 330 330" stroke="#38bdf8" strokeWidth="2.5" filter="url(#soft)" /><path d="M-60 60 L 260 360" stroke="#0ea5e9" strokeWidth="1.5" opacity=".7" /></g>
          <g className="neon"><path d="M1000 330 C 1200 300, 1450 360, 1750 300" stroke="#7dd3fc" strokeWidth="1.6" filter="url(#soft)" opacity=".8" /></g>
        </g>
        <path d="M-100 430 C 200 380, 520 520, 760 470" stroke="#e2e8f0" strokeWidth="1" fill="none" opacity=".18" />
      </svg>
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,.7) 100%)" }} />
    </div>
  );
}
