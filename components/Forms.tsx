"use client";
import { useId, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mail, Lock, User, Eye, EyeOff, ArrowRight } from "lucide-react";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.25 2.69 1.28 6.61l3.66 2.84C5.8 6.86 8.64 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.81-2.4 3.68l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.82z"
      />
      <path
        fill="#FBBC05"
        d="M4.94 14.55A7.01 7.01 0 0 1 4.58 12c0-.89.15-1.75.36-2.55L1.28 6.61A11.97 11.97 0 0 0 0 12c0 1.93.46 3.76 1.28 5.39l3.66-2.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.73-2.9c-1.07.72-2.44 1.15-4.2 1.15-3.36 0-6.2-1.86-7.06-4.45l-3.66 2.84C3.25 21.31 7.31 24 12 24z"
      />
    </svg>
  );
}

function Field({
  icon: Icon,
  label,
  type = "text",
  placeholder,
  autoComplete,
}: {
  icon: typeof Mail;
  label: string;
  type?: string;
  placeholder: string;
  autoComplete?: string;
}) {
  const id = useId();
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const isPw = type === "password";

  return (
    <div data-reveal className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[12.5px] font-medium leading-none text-[#d6e6f7]"
      >
        {label}
      </label>
      <motion.div
        className="flex h-[42px] items-center rounded-lg border bg-[#091324]/85"
        animate={{
          borderColor: focus
            ? "rgba(56, 189, 248, 0.72)"
            : "rgba(186, 230, 253, 0.14)",
          boxShadow: focus
            ? "0 0 0 3px rgba(56, 189, 248, 0.16), 0 6px 16px -4px rgba(2, 132, 199, 0.25)"
            : "0 0 0 0 rgba(56, 189, 248, 0)",
        }}
        transition={{ duration: 0.2 }}
      >
        <motion.span
          className="ml-3.5 flex shrink-0"
          animate={{
            color: focus ? "#7dd3fc" : "rgba(176, 206, 235, 0.65)",
            scale: focus ? 1.06 : 1,
          }}
        >
          <Icon size={15} />
        </motion.span>
        <input
          id={id}
          type={isPw && show ? "text" : type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          className="h-full min-w-0 flex-1 bg-transparent pl-2.5 pr-3 text-[13.5px] text-[#f1f6fc] outline-none placeholder:text-[#9bb7d4]/50"
        />
        {isPw && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="mr-3 flex rounded p-1 text-[#9bb7d4] transition-colors hover:text-[#f1f6fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
            aria-label={show ? "Hide password" : "Show password"}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={String(show)}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.12 }}
                className="flex"
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </motion.span>
            </AnimatePresence>
          </button>
        )}
      </motion.div>
    </div>
  );
}

function Check({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState(true);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={() => setOn(!on)}
      className="flex items-center gap-2 rounded text-[12.5px] text-[#b4cce4] transition-colors hover:text-[#f1f6fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
    >
      <motion.span
        className="grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border"
        animate={{
          backgroundColor: on ? "#38bdf8" : "rgba(255,255,255,0)",
          borderColor: on ? "#38bdf8" : "rgba(186, 230, 253, 0.35)",
        }}
        whileTap={{ scale: 0.88 }}
      >
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
          <motion.path
            d="M2.5 6.2l2.2 2.2 4.8-5"
            fill="none"
            stroke="#041c30"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            pathLength={1}
            strokeDasharray="1 1"
            animate={{ strokeDashoffset: on ? 0 : 1 }}
            transition={{ duration: 0.2 }}
          />
        </svg>
      </motion.span>
      <span>{children}</span>
    </button>
  );
}

function Submit({ children }: { children: React.ReactNode }) {
  return (
    <motion.button
      data-reveal
      type="submit"
      className="btn-primary group flex h-[42px] w-full items-center justify-center gap-2 rounded-lg text-[13.5px] font-semibold tracking-[-0.01em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08101e]"
      whileHover={{
        y: -1,
        boxShadow:
          "0 14px 28px -6px rgba(14, 165, 233, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.5)",
      }}
      whileTap={{ scale: 0.985 }}
    >
      {children}
      <ArrowRight
        size={15}
        className="transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </motion.button>
  );
}

function OrDivider() {
  return (
    <div data-reveal className="flex items-center gap-3 py-0.5">
      <span className="h-px flex-1 bg-white/10" />
      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#9bb7d4]/70">
        or
      </span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  return (
    <motion.button
      data-reveal
      type="button"
      className="flex h-[42px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.14] bg-white/[0.05] text-[13.5px] font-medium text-[#f1f6fc] transition-colors hover:border-white/[0.24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08101e]"
      whileHover={{ y: -1, backgroundColor: "rgba(255, 255, 255, 0.1)" }}
      whileTap={{ scale: 0.985 }}
    >
      <GoogleIcon />
      <span>{label}</span>
    </motion.button>
  );
}

function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="pl-14 pr-2">
      <h1
        data-reveal
        className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.03em] text-[#f1f6fc]"
      >
        {title}
      </h1>
      <p
        data-reveal
        className="mt-1 text-[13px] leading-snug text-[#9bb7d4]"
      >
        {subtitle}
      </p>
    </div>
  );
}

function Foot({
  q,
  cta,
  onClick,
}: {
  q: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <p
      data-reveal
      className="pr-12 text-center text-[13px] leading-none text-[#9bb7d4]"
    >
      {q}{" "}
      <button
        type="button"
        onClick={onClick}
        className="rounded font-semibold text-[#f1f6fc] underline decoration-sky-400/50 underline-offset-4 transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
      >
        {cta}
      </button>
    </p>
  );
}

export function SignIn({ onSwap }: { onSwap: () => void }) {
  return (
    <form
      data-form="signin"
      onSubmit={(e) => e.preventDefault()}
      className="absolute inset-0 flex flex-col justify-between px-10 pb-8 pt-7"
    >
      <Header
        title="Welcome back"
        subtitle="Sign in to your BriefReady builder workspace."
      />

      <div className="flex flex-col gap-3.5">
        <Field
          icon={Mail}
          label="Email Address"
          type="email"
          placeholder="builder@studio.com"
          autoComplete="email"
        />
        <Field
          icon={Lock}
          label="Password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
        />
        <div data-reveal className="flex items-center justify-between pt-0.5">
          <Check>Keep me signed in</Check>
          <a
            href="#"
            className="rounded text-[12.5px] text-[#9bb7d4] transition-colors hover:text-[#f1f6fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
          >
            Forgot password?
          </a>
        </div>
        <div className="flex flex-col gap-2.5 pt-1">
          <Submit>Sign In</Submit>
          <OrDivider />
          <GoogleButton />
        </div>
      </div>

      <Foot q="Need a builder account?" cta="Create one" onClick={onSwap} />
    </form>
  );
}

export function SignUp({ onSwap }: { onSwap: () => void }) {
  return (
    <form
      data-form="signup"
      onSubmit={(e) => e.preventDefault()}
      className="absolute inset-0 flex flex-col justify-between px-10 pb-8 pt-7"
    >
      <Header
        title="Create account"
        subtitle="Set up your BriefReady builder workspace."
      />

      <div className="flex flex-col gap-3">
        <Field
          icon={User}
          label="Display Name"
          placeholder="Alex Mehta"
          autoComplete="name"
        />
        <Field
          icon={Mail}
          label="Email Address"
          type="email"
          placeholder="builder@studio.com"
          autoComplete="email"
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            icon={Lock}
            label="Password"
            type="password"
            placeholder="Min. 8 chars"
            autoComplete="new-password"
          />
          <Field
            icon={Lock}
            label="Confirm Password"
            type="password"
            placeholder="Repeat password"
            autoComplete="new-password"
          />
        </div>
        <div className="flex flex-col gap-2.5 pt-1">
          <Submit>Create Account</Submit>
          <OrDivider />
          <GoogleButton />
        </div>
      </div>

      <Foot q="Already have an account?" cta="Sign In" onClick={onSwap} />
    </form>
  );
}
