"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import gsap from "gsap";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import Logo from "@/components/Logo";
import LoginVideoPanel from "@/components/auth/LoginVideoPanel";

type AuthMode = "signin" | "signup";

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_init_failed: "Could not start Google sign-in.",
  google_not_configured: "Google sign-in is not configured on the server yet.",
  google_exchange_failed: "Could not verify your Google session. Please try again.",
  google_callback_failed: "Could not complete Google sign-in. Please try again.",
  account_disabled: "This builder account is deactivated.",
};

function getSafeNextPath(raw: string | null): string {
  if (!raw) return "/";
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) {
    return raw;
  }
  return "/";
}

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

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<AuthMode>("signin");

  // Sign-in state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotPopover, setShowForgotPopover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sign-up state (existing registration flow)
  const [displayName, setDisplayName] = useState("");
  const [signUpEmail, setSignUpEmail] = useState("");
  const [signUpPassword, setSignUpPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  const emailId = useId();
  const passwordId = useId();
  const rememberId = useId();
  const displayNameId = useId();
  const signUpEmailId = useId();
  const signUpPasswordId = useId();
  const confirmPasswordId = useId();

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const forgotWrapperRef = useRef<HTMLDivElement>(null);
  const leftColRef = useRef<HTMLDivElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const revealLayerRef = useRef<HTMLDivElement>(null);
  const formContentRef = useRef<HTMLDivElement>(null);
  const switchingRef = useRef(false);

  useEffect(() => {
    const code = searchParams.get("error");
    if (code && OAUTH_ERRORS[code]) {
      setError(OAUTH_ERRORS[code]);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!showForgotPopover) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowForgotPopover(false);
      }
    }

    function handleClickOutside(e: MouseEvent) {
      if (
        forgotWrapperRef.current &&
        !forgotWrapperRef.current.contains(e.target as Node)
      ) {
        setShowForgotPopover(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showForgotPopover]);

  function switchMode(nextMode: AuthMode) {
    if (switchingRef.current || nextMode === mode) return;
    setError(null);
    setShowForgotPopover(false);

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const leftEl = leftColRef.current;
    const coverEl = coverRef.current;
    const revealEl = revealLayerRef.current;
    const contentEl = formContentRef.current;

    if (reduced || !leftEl || !coverEl || !revealEl || !contentEl) {
      setMode(nextMode);
      return;
    }

    switchingRef.current = true;

    const leftRect = leftEl.getBoundingClientRect();
    const logoRect = logoWrapRef.current?.getBoundingClientRect();
    const cx = logoRect
      ? logoRect.left - leftRect.left + logoRect.width / 2
      : leftRect.width / 2;
    const cy = logoRect
      ? logoRect.top - leftRect.top + logoRect.height / 2
      : leftRect.height / 2;
    const radius =
      Math.hypot(
        Math.max(cx, leftRect.width - cx),
        Math.max(cy, leftRect.height - cy)
      ) + 32;

    gsap.killTweensOf([coverEl, revealEl, contentEl]);
    gsap.set(coverEl, {
      opacity: 1,
      zIndex: 30,
      clipPath: `circle(0px at ${cx}px ${cy}px)`,
    });

    gsap.to(coverEl, {
      clipPath: `circle(${radius}px at ${cx}px ${cy}px)`,
      duration: 0.36,
      ease: "power2.inOut",
      onComplete: () => {
        setMode(nextMode);
        requestAnimationFrame(() => {
          const items = gsap.utils.toArray<HTMLElement>(
            "[data-reveal]",
            contentEl
          );

          gsap.set(coverEl, { zIndex: 10 });
          gsap.set(revealEl, {
            clipPath: `circle(0px at ${cx}px ${cy}px)`,
          });
          gsap.set(items, {
            opacity: 0,
            y: 14,
            filter: "blur(6px)",
          });

          const tl = gsap.timeline({
            onComplete: () => {
              gsap.set(revealEl, { clipPath: "none" });
              gsap.set(coverEl, { opacity: 0, clipPath: "none", zIndex: 30 });
              switchingRef.current = false;
            },
          });

          tl.to(
            revealEl,
            {
              clipPath: `circle(${radius}px at ${cx}px ${cy}px)`,
              duration: 0.5,
              ease: "power2.inOut",
            },
            0
          ).to(
            items,
            {
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              duration: 0.55,
              stagger: 0.04,
              ease: "power3.out",
              clearProps: "filter,transform",
            },
            0.12
          );
        });
      },
    });
  }

  function handleGoogle() {
    if (busy) return;
    setError(null);
    setBusy(true);
    window.location.assign("/api/auth/google");
  }

  async function handleSignIn(e: React.FormEvent) {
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

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 401) {
          setError("Email or password is incorrect.");
        } else if (res.status === 429 || res.status === 403) {
          setError(data.error ?? "Email or password is incorrect.");
        } else {
          setError("Email or password is incorrect.");
        }
        setBusy(false);
        requestAnimationFrame(() => {
          passwordInputRef.current?.focus();
        });
        return;
      }

      const nextPath = getSafeNextPath(searchParams.get("next"));
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (signUpPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (signUpPassword !== confirmPassword) {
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
          email: signUpEmail,
          password: signUpPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        setError(data.error ?? "Unable to create account.");
        setBusy(false);
        return;
      }

      const nextPath = getSafeNextPath(searchParams.get("next"));
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="login-theme min-h-dvh w-full">
      <div className="login-card flex min-h-dvh w-full flex-col justify-center overflow-hidden min-[900px]:grid min-[900px]:grid-cols-[48%_52%]">
        {/* Left column: form */}
        <div
          ref={leftColRef}
          className="relative overflow-hidden bg-[var(--login-card)]"
        >
          {/* Colour cover overlay scoped strictly to the left column */}
          <div
            ref={coverRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 opacity-0"
            style={{
              background:
                "radial-gradient(circle at 35% 25%, #2563EB 0%, #1D4ED8 45%, #11233b 100%)",
            }}
          />

          <div
            ref={revealLayerRef}
            className="relative z-20 flex h-full w-full flex-col justify-center bg-[var(--login-card)] px-6 py-8 min-[480px]:px-10 min-[480px]:py-10 min-[900px]:px-12 min-[1100px]:px-16"
          >
            <div
              ref={formContentRef}
              className="mx-auto w-full max-w-[400px]"
            >
            {/* 1. Dashboard logo */}
            <div ref={logoWrapRef} className="mb-6 inline-block">
              <Logo size={40} className="text-[#1e3a5f]" />
            </div>

            {mode === "signin" ? (
              <>
                {/* 2. Heading */}
                <h1
                  data-reveal
                  className="font-display text-[30px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--login-ink)]"
                >
                  Welcome back
                </h1>

                {/* 3. Subline */}
                <p
                  data-reveal
                  className="mt-2 text-[14px] leading-relaxed text-[var(--login-muted)]"
                >
                  Turn vague client requests into briefs you both approve.
                </p>

                <form onSubmit={handleSignIn} className="mt-6 flex flex-col gap-4">
                  {/* 4. Email field */}
                  <div data-reveal className="flex flex-col gap-1.5">
                    <label
                      htmlFor={emailId}
                      className="text-[13px] font-medium text-[var(--login-ink)]"
                    >
                      Email
                    </label>
                    <div className="login-input-wrap flex items-center px-3.5">
                      <input
                        id={emailId}
                        type="email"
                        placeholder="you@studio.com"
                        autoComplete="username"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="login-input h-full w-full min-w-0 bg-transparent text-[14px] outline-none"
                      />
                    </div>
                  </div>

                  {/* 5. Password field */}
                  <div data-reveal className="flex flex-col gap-1.5">
                    <label
                      htmlFor={passwordId}
                      className="text-[13px] font-medium text-[var(--login-ink)]"
                    >
                      Password
                    </label>
                    <div className="login-input-wrap flex items-center pl-3.5 pr-2">
                      <input
                        ref={passwordInputRef}
                        id={passwordId}
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="login-input h-full w-full min-w-0 flex-1 bg-transparent text-[14px] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--login-muted)] transition-colors hover:text-[var(--login-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--login-primary)]"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* 6. Remember me + Forgot password */}
                  <div data-reveal className="relative flex items-center justify-between pt-0.5">
                    <label
                      htmlFor={rememberId}
                      className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-[var(--login-ink)]"
                    >
                      <input
                        id={rememberId}
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="login-checkbox h-4 w-4 cursor-pointer rounded border-[var(--login-border)]"
                      />
                      <span>Remember me</span>
                    </label>

                    <div ref={forgotWrapperRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setShowForgotPopover((v) => !v)}
                        aria-expanded={showForgotPopover}
                        className="login-link text-[13px] font-medium"
                      >
                        Forgot password?
                      </button>

                      {showForgotPopover && (
                        <div
                          role="dialog"
                          aria-label="Password reset instructions"
                          className="absolute right-0 top-full z-20 mt-2 w-60 rounded-xl border border-[var(--login-border)] bg-[var(--login-card)] p-3 text-[12.5px] leading-snug text-[var(--login-ink)] shadow-lg"
                        >
                          Ask your workspace admin to reset it.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline error above button */}
                  {error && (
                    <div
                      role="alert"
                      className="login-error-tray flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-medium"
                    >
                      <AlertCircle
                        size={16}
                        className="shrink-0 text-[var(--login-ink)]"
                        aria-hidden="true"
                      />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* 7. Primary button */}
                  <button
                    data-reveal
                    type="submit"
                    disabled={busy}
                    className="login-btn-primary mt-1 flex w-full items-center justify-center gap-2 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {busy ? (
                      <>
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                        <span>Signing in…</span>
                      </>
                    ) : (
                      <span>Sign in</span>
                    )}
                  </button>

                  <div data-reveal className="flex items-center gap-3 py-0.5">
                    <span className="h-px flex-1 bg-[var(--login-border)]" />
                    <span className="text-[13px] text-[var(--login-muted)]">
                      Or, Sign in with
                    </span>
                    <span className="h-px flex-1 bg-[var(--login-border)]" />
                  </div>

                  <button
                    data-reveal
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="login-btn-secondary flex w-full items-center justify-center gap-2.5 text-[14px] font-medium disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                </form>

                {/* 8. Footer */}
                <p data-reveal className="mt-6 text-center text-[13px] text-[var(--login-muted)]">
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="login-link font-medium underline underline-offset-4"
                  >
                    Create one
                  </button>
                </p>
              </>
            ) : (
              <>
                <h1 data-reveal className="font-display text-[28px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--login-ink)]">
                  Create account
                </h1>
                <p data-reveal className="mt-1.5 text-[14px] leading-relaxed text-[var(--login-muted)]">
                  Set up your BriefReady builder workspace.
                </p>

                <form onSubmit={handleSignUp} className="mt-5 flex flex-col gap-3">
                  <div data-reveal className="flex flex-col gap-1">
                    <label
                      htmlFor={displayNameId}
                      className="text-[13px] font-medium text-[var(--login-ink)]"
                    >
                      Display name
                    </label>
                    <div className="login-input-wrap flex items-center px-3.5">
                      <input
                        id={displayNameId}
                        type="text"
                        placeholder="Alex Mehta"
                        autoComplete="name"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="login-input h-full w-full min-w-0 bg-transparent text-[14px] outline-none"
                      />
                    </div>
                  </div>

                  <div data-reveal className="flex flex-col gap-1">
                    <label
                      htmlFor={signUpEmailId}
                      className="text-[13px] font-medium text-[var(--login-ink)]"
                    >
                      Email
                    </label>
                    <div className="login-input-wrap flex items-center px-3.5">
                      <input
                        id={signUpEmailId}
                        type="email"
                        placeholder="you@studio.com"
                        autoComplete="email"
                        required
                        value={signUpEmail}
                        onChange={(e) => setSignUpEmail(e.target.value)}
                        className="login-input h-full w-full min-w-0 bg-transparent text-[14px] outline-none"
                      />
                    </div>
                  </div>

                  <div data-reveal className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={signUpPasswordId}
                        className="text-[13px] font-medium text-[var(--login-ink)]"
                      >
                        Password
                      </label>
                      <div className="login-input-wrap flex items-center pl-3.5 pr-1.5">
                        <input
                          id={signUpPasswordId}
                          type={showSignUpPassword ? "text" : "password"}
                          placeholder="Min. 8 chars"
                          autoComplete="new-password"
                          required
                          value={signUpPassword}
                          onChange={(e) => setSignUpPassword(e.target.value)}
                          className="login-input h-full w-full min-w-0 flex-1 bg-transparent text-[14px] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword((s) => !s)}
                          aria-label={
                            showSignUpPassword ? "Hide password" : "Show password"
                          }
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--login-muted)] hover:text-[var(--login-ink)]"
                        >
                          {showSignUpPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={confirmPasswordId}
                        className="text-[13px] font-medium text-[var(--login-ink)]"
                      >
                        Confirm password
                      </label>
                      <div className="login-input-wrap flex items-center px-3.5">
                        <input
                          id={confirmPasswordId}
                          type={showSignUpPassword ? "text" : "password"}
                          placeholder="Repeat password"
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="login-input h-full w-full min-w-0 bg-transparent text-[14px] outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="login-error-tray flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-medium"
                    >
                      <AlertCircle
                        size={16}
                        className="shrink-0 text-[var(--login-ink)]"
                        aria-hidden="true"
                      />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    data-reveal
                    type="submit"
                    disabled={busy}
                    className="login-btn-primary mt-1 flex w-full items-center justify-center gap-2 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {busy ? (
                      <>
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                        <span>Creating account…</span>
                      </>
                    ) : (
                      <span>Create account</span>
                    )}
                  </button>

                  <div data-reveal className="flex items-center gap-3 py-0.5">
                    <span className="h-px flex-1 bg-[var(--login-border)]" />
                    <span className="text-[13px] text-[var(--login-muted)]">
                      Or, Sign up with
                    </span>
                    <span className="h-px flex-1 bg-[var(--login-border)]" />
                  </div>

                  <button
                    data-reveal
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="login-btn-secondary flex w-full items-center justify-center gap-2.5 text-[14px] font-medium disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                </form>

                <p data-reveal className="mt-5 text-center text-[13px] text-[var(--login-muted)]">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className="login-link font-medium underline underline-offset-4"
                  >
                    Sign in
                  </button>
                </p>
              </>
            )}
            </div>
          </div>
        </div>

        {/* Right column: stock video panel */}
        <div className="hidden h-full w-full bg-[var(--login-tray)] min-[900px]:block">
          <LoginVideoPanel />
        </div>
      </div>
    </div>
  );
}
