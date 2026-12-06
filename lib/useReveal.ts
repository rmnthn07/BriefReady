"use client";
import { RefObject, useEffect } from "react";
import gsap from "gsap";

/** Blur-in stagger for every [data-r] element inside `ref` (matches the video). */
export function useReveal(ref: RefObject<HTMLElement | null>, enabled = true, delay = 0) {
  useEffect(() => {
    if (!enabled || !ref.current) return;
    const els = ref.current.querySelectorAll("[data-r]");
    const tween = gsap.fromTo(
      els,
      { opacity: 0, y: 18, filter: "blur(8px)" },
      {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.055,
        delay,
        clearProps: "filter,transform",
      }
    );
    return () => {
      tween.kill();
    };
  }, [enabled, delay, ref]);
}
