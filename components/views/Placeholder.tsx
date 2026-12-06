"use client";
import { useRef } from "react";
import Card from "@/components/ui/Card";
import { useReveal } from "@/lib/useReveal";
import { useRevealed } from "@/lib/RevealContext";

export default function Placeholder({ label }: { label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, useRevealed(), 0.1);
  return (
    <div ref={ref}>
      <Card data-r className="grid h-[320px] place-items-center text-[13px] text-muted">{label} is not part of the reference clip.</Card>
    </div>
  );
}
