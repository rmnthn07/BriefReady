"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, X } from "lucide-react";
import Card from "@/components/ui/Card";

const STEPS = [
  {
    step: 1,
    title: "Paste the client request",
    body: "Save the client's original message once. BriefReady locks it so every future decision traces back to their exact words.",
  },
  {
    step: 2,
    title: "Extract & verify requirements",
    body: "AI classifies items as Confirmed, Unclear, or Missing. Every Confirmed or Unclear item carries a verbatim quote; Missing items stay out of scope.",
  },
  {
    step: 3,
    title: "Send targeted questions",
    body: "Pick what needs clarification, draft plain-language questions, and share a no-login token link with your client.",
  },
  {
    step: 4,
    title: "Review proposed changes",
    body: "Client answers become proposed clarifications, additions, modifications, or rejections. Nothing updates until you accept or edit.",
  },
  {
    step: 5,
    title: "Draft & approve the Final Brief",
    body: "Once open items are resolved, polish the Final Brief, approve it as the builder, and send the client approval link.",
  },
  {
    step: 6,
    title: "Mutual approval & export",
    body: "A brief becomes Final only when both builder and client approve the exact same version, unlocking Markdown and PDF export.",
  },
];

export default function HelpView() {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">
            How BriefReady works
          </h2>
          <p className="mt-0.5 text-[12px] text-muted">
            Six steps from a vague client request to a mutually approved brief.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
        >
          <BookOpen size={14} />
          Open guide
        </button>
      </Card>

      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-[70] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-ink/20 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 36 }}
              className="relative z-10 flex h-full w-full max-w-[440px] flex-col overflow-y-auto rounded-l-[28px] bg-white p-6 shadow-card"
            >
              <div className="flex items-start justify-between border-b border-line pb-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-ink">
                    How BriefReady works
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Six-step workflow from request to Final brief
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close guide"
                  className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:bg-tray hover:text-ink"
                >
                  <X size={15} />
                </button>
              </div>

              <ol className="mt-5 space-y-3">
                {STEPS.map((s) => (
                  <li
                    key={s.step}
                    className="rounded-2xl border border-line bg-tray/40 p-4"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">
                        {s.step}
                      </span>
                      <span className="text-[13px] font-semibold text-ink">
                        {s.title}
                      </span>
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-muted">
                      {s.body}
                    </p>
                  </li>
                ))}
              </ol>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
