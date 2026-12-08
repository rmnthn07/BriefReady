"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Stock video source:
 * - Clip: "Typing on a laptop" (Mixkit #242)
 * - Page URL: https://mixkit.co/free-stock-video/typing-on-a-laptop-242/
 * - Licence: Mixkit Stock Video Free License (commercial & non-commercial use without attribution)
 *            https://mixkit.co/license/
 */
export default function LoginVideoPanel() {
  // Default to false on SSR and initial hydration so mobile (<900px) never downloads the video.
  const [isWide, setIsWide] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const wideMq = window.matchMedia("(min-width: 900px)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const updateWide = () => setIsWide(wideMq.matches);
    const updateMotion = () => setReducedMotion(motionMq.matches);

    updateWide();
    updateMotion();

    wideMq.addEventListener("change", updateWide);
    motionMq.addEventListener("change", updateMotion);
    return () => {
      wideMq.removeEventListener("change", updateWide);
      motionMq.removeEventListener("change", updateMotion);
    };
  }, []);

  useEffect(() => {
    if (!isWide || reducedMotion || videoFailed) return;
    const video = videoRef.current;
    if (!video) return;

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Autoplay blocked: keep showing the poster cleanly.
        setVideoFailed(true);
      });
    }
  }, [isWide, reducedMotion, videoFailed]);

  if (!isWide) {
    return null;
  }

  const showPosterOnly = reducedMotion || videoFailed;

  return (
    <div
      className="relative hidden h-full w-full overflow-hidden bg-[#0F172A] min-[900px]:block"
      aria-hidden="true"
    >
      {showPosterOnly ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/media/login/login-hero-poster.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/media/login/login-hero-poster.jpg"
          aria-hidden="true"
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        >
          <source src="/media/login/login-hero.webm" type="video/webm" />
          <source src="/media/login/login-hero.mp4" type="video/mp4" />
        </video>
      )}

      {/* Soft slate gradient + faint blue tint so the clip harmonizes with the login theme */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(15, 23, 42, 0.05), rgba(15, 23, 42, 0.35)), rgba(37, 99, 235, 0.08)",
        }}
      />

      {/* Bottom-left caption */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-7">
        <p className="max-w-[320px] text-[13px] font-medium leading-snug text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.65)]">
          Every requirement traced to your client&apos;s own words.
        </p>
      </div>
    </div>
  );
}
