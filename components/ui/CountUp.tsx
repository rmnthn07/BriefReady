"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";

interface Props {
  to: number;
  start?: boolean;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  delay?: number;
  className?: string;
}

const fmt = (n: number, d: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function CountUp({ to, start = true, prefix = "", suffix = "", decimals = 0, duration = 1.5, delay = 0, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!start) return;
    const o = { v: 0 };
    const t = gsap.to(o, {
      v: to,
      duration,
      delay,
      ease: "power3.out",
      onUpdate() {
        if (ref.current) ref.current.textContent = prefix + fmt(o.v, decimals) + suffix;
      },
    });
    return () => {
      t.kill();
    };
  }, [start, to, prefix, suffix, decimals, duration, delay]);
  return (
    <span ref={ref} className={className}>
      {prefix}
      {fmt(0, decimals)}
      {suffix}
    </span>
  );
}
