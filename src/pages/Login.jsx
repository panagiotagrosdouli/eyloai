import React, { useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock, Loader2, ShieldCheck, WandSparkles } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import ResendConfirmation from "@/components/auth/ResendConfirmation";
import { AppErrorCode } from "@/lib/supabase/errors";
import { getSafeRedirect } from "@/lib/auth/safeRedirect";
import { useAuth } from "@/lib/AuthContext";

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signIn, signInWithMagicLink } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState(() => typeof state?.email === "string" ? state.email : "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState("");
  const submissionInProgress = useRef(false);

  const destination = getSafeRedirect(searchParams.get("from"));
  const registerHref = destination === "/home"
    ? "/register"
    : `/register?from=${encodeURIComponent(destination)}`;
  const forgotHref = destination === "/home"
    ? "/forgot-password"
    : `/forgot-password?from=${encodeURIComponent(destination)}`;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submissionInProgress.current) return;
    submissionInProgress.current = true;
    setError("");
    setMagicLinkSent(false);
    setUnconfirmedEmail("");
    setLoading(true);

    try {
      const result = await signIn(email, password);
      if (!result.ok) {
        setError(result.error?.message || "Unable to sign in. Please retry.");
        if (result.error?.code === AppErrorCode.EMAIL_NOT_CONFIRMED) setUnconfirmedEmail(email);
        return;
      }
      navigate(destination, { replace: true });
    } catch {
      setError("Sign in could not be completed. Check your connection and retry.");
    } finally {
      submissionInProgress.current = false;
      setLoading(false);
    }
  };

  const callbackUrl = () => {
    const url = new URL(`${import.meta.env.BASE_URL}auth/callback`, window.location.origin);
    url.searchParams.set("from", destination);
    return url.toString();
  };

  const handleMagicLink = async () => {
    if (submissionInProgress.current) return;
    setError("");
    setMagicLinkSent(false);
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }

    submissionInProgress.current = true;
    setLoading(true);
    try {
      const result = await signInWithMagicLink(email, callbackUrl());
      if (!result.ok) {
        setError(result.error?.message || "Could not send the sign-in link.");
        return;
      }
      setMagicLinkSent(true);
    } catch {
      setError("The sign-in link could not be sent. Please retry.");
    } finally {
      submissionInProgress.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="Continue your research"
      subtitle="Return to your saved evidence, project decisions and EYRA context."
      footer={
        <>
          New to EYLO?{" "}
          <Link to={registerHref} className="font-medium text-[var(--company-action)] hover:underline">
            Create a private workspace
          </Link>
        </>
      }
    >
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] p-4 text-sm leading-6 text-[var(--company-ink)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--company-action)]" aria-hidden="true" />
        <p>Use your password or request a one-time sign-in link. You will return to the page that sent you here.</p>
      </div>

      {error && (
        <div role="alert" aria-live="polite" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {unconfirmedEmail && (
        <div className="mb-4"><ResendConfirmation key={unconfirmedEmail} email={unconfirmedEmail} redirectTo={callbackUrl()} /></div>
      )}

      {magicLinkSent && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          The request was accepted. Check your inbox and spam for a secure sign-in link. EYLO cannot confirm delivery; retry later if it does not arrive.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email" className="text-[var(--company-ink)]">Email address</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              required
              disabled={loading}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-[var(--company-ink)]">Password</Label>
            <Link to={forgotHref} className="text-xs text-[var(--company-action)] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              required
              disabled={loading}
            />
          </div>
        </div>

        <Button type="submit" className="h-12 w-full rounded-xl font-semibold shadow-sm" disabled={loading || !email.trim() || !password}>
          {loading ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />Signing in…</>
          ) : (
            "Continue with password"
          )}
        </Button>

        <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.14em] text-slate-600">
          <span className="h-px flex-1 bg-slate-200" />
          or
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="h-12 w-full rounded-xl border-slate-200 bg-white font-medium text-slate-700 hover:bg-slate-50"
          disabled={loading}
          onClick={handleMagicLink}
        >
          <WandSparkles className="mr-2 h-4 w-4" /> Email me a secure sign-in link
        </Button>
      </form>
    </AuthLayout>
  );
}
