"use client";
import { useEffect, useId, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Mail, Lock, User, Eye, EyeOff, ArrowRight } from "lucide-react";

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_init_failed: "Could not start Google sign-in.",
  google_not_configured: "Google sign-in is not configured on the server yet.",
  google_exchange_failed: "Could not verify your Google session. Please try again.",
  google_callback_failed: "Could not complete Google sign-in. Please try again.",
  account_disabled: "This builder account is deactivated.",
};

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
  value,
  onChange,
  required = true,
}: {
  icon: typeof Mail;
  label: string;
  type?: string;
  placeholder: string;
  autoComplete?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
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
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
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

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 rounded text-[12.5px] text-[#b4cce4] transition-colors hover:text-[#f1f6fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
    >
      <motion.span
        className="grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border"
        animate={{
          backgroundColor: checked ? "#38bdf8" : "rgba(255,255,255,0)",
          borderColor: checked ? "#38bdf8" : "rgba(186, 230, 253, 0.35)",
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
            animate={{ strokeDashoffset: checked ? 0 : 1 }}
            transition={{ duration: 0.2 }}
          />
        </svg>
      </motion.span>
      <span>{children}</span>
    </button>
  );
}

function Submit({
  disabled,
  children,
}: {
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      data-reveal
      type="submit"
      disabled={disabled}
      className="btn-primary group flex h-[42px] w-full items-center justify-center gap-2 rounded-lg text-[13.5px] font-semibold tracking-[-0.01em] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08101e]"
      whileHover={
        disabled
          ? undefined
          : {
              y: -1,
              boxShadow:
                "0 14px 28px -6px rgba(14, 165, 233, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.5)",
            }
      }
      whileTap={disabled ? undefined : { scale: 0.985 }}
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

function GoogleButton({
  disabled,
  onClick,
}: {
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      data-reveal
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex h-[42px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.14] bg-white/[0.05] text-[13.5px] font-medium text-[#f1f6fc] transition-colors hover:border-white/[0.24] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#08101e]"
      whileHover={
        disabled
          ? undefined
          : { y: -1, backgroundColor: "rgba(255, 255, 255, 0.1)" }
      }
      whileTap={disabled ? undefined : { scale: 0.985 }}
    >
      <GoogleIcon />
      <span>Continue with Google</span>
    </motion.button>
  );
}

function Header({
  title,
  subtitle,
  error,
}: {
  title: string;
  subtitle: string;
  error: string | null;
}) {
  return (
    <div className="pl-14 pr-2">
      <h1
        data-reveal
        className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.03em] text-[#f1f6fc]"
      >
        {title}
      </h1>
      {error ? (
        <p
          role="alert"
          className="mt-1.5 rounded-md border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[12px] font-medium leading-snug text-rose-200"
        >
          {error}
        </p>
      ) : (
        <p data-reveal className="mt-1 text-[13px] leading-snug text-[#9bb7d4]">
          {subtitle}
        </p>
      )}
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("error");
    if (code && OAUTH_ERRORS[code]) {
      setError(OAUTH_ERRORS[code]);
    }
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "Invalid email or password.");
        setBusy(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  function handleGoogle() {
    if (busy) return;
    setError(null);
    setBusy(true);
    window.location.assign("/api/auth/google");
  }

  return (
    <form
      data-form="signin"
      onSubmit={handleSubmit}
      className="absolute inset-0 flex flex-col justify-between px-10 pb-8 pt-7"
    >
      <Header
        title="Welcome back"
        subtitle="Sign in to your BriefReady builder workspace."
        error={error}
      />

      <div className="flex flex-col gap-3.5">
        <Field
          icon={Mail}
          label="Email Address"
          type="email"
          placeholder="builder@studio.com"
          autoComplete="email"
          value={email}
          onChange={setEmail}
        />
        <Field
          icon={Lock}
          label="Password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <div data-reveal className="flex items-center justify-between pt-0.5">
          <Check checked={rememberMe} onChange={setRememberMe}>
            Keep me signed in
          </Check>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setError("Contact your workspace admin to reset your password.");
            }}
            className="rounded text-[12.5px] text-[#9bb7d4] transition-colors hover:text-[#f1f6fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
          >
            Forgot password?
          </a>
        </div>
        <div className="flex flex-col gap-2.5 pt-1">
          <Submit disabled={busy}>
            {busy ? "Signing In..." : "Sign In"}
          </Submit>
          <OrDivider />
          <GoogleButton disabled={busy} onClick={handleGoogle} />
        </div>
      </div>

      <Foot q="Need a builder account?" cta="Create one" onClick={onSwap} />
    </form>
  );
}

export function SignUp({ onSwap }: { onSwap: () => void }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          email,
          password,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "Unable to create account.");
        setBusy(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  function handleGoogle() {
    if (busy) return;
    setError(null);
    setBusy(true);
    window.location.assign("/api/auth/google");
  }

  return (
    <form
      data-form="signup"
      onSubmit={handleSubmit}
      className="absolute inset-0 flex flex-col justify-between px-10 pb-8 pt-7"
    >
      <Header
        title="Create account"
        subtitle="Set up your BriefReady builder workspace."
        error={error}
      />

      <div className="flex flex-col gap-3">
        <Field
          icon={User}
          label="Display Name"
          placeholder="Alex Mehta"
          autoComplete="name"
          value={displayName}
          onChange={setDisplayName}
        />
        <Field
          icon={Mail}
          label="Email Address"
          type="email"
          placeholder="builder@studio.com"
          autoComplete="email"
          value={email}
          onChange={setEmail}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            icon={Lock}
            label="Password"
            type="password"
            placeholder="Min. 8 chars"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
          />
          <Field
            icon={Lock}
            label="Confirm Password"
            type="password"
            placeholder="Repeat password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
        </div>
        <div className="flex flex-col gap-2.5 pt-1">
          <Submit disabled={busy}>
            {busy ? "Creating Account..." : "Create Account"}
          </Submit>
          <OrDivider />
          <GoogleButton disabled={busy} onClick={handleGoogle} />
        </div>
      </div>

      <Foot q="Already have an account?" cta="Sign In" onClick={onSwap} />
    </form>
  );
}
