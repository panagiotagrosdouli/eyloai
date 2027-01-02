import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowLeft, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { useAuth } from "@/lib/AuthContext";
import { forgotPasswordSchema } from "@/lib/validation/auth";
import { getSafeRedirect } from "@/lib/auth/safeRedirect";

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const destination = getSafeRedirect(searchParams.get("from"));
  const loginHref = destination === "/home"
    ? "/login"
    : `/login?from=${encodeURIComponent(destination)}`;

  const onSubmit = async ({ email }) => {
    setFormError("");
    const resetUrl = new URL(`${import.meta.env.BASE_URL}reset-password`, window.location.origin);
    resetUrl.searchParams.set("from", destination);
    try {
      const result = await resetPassword(email, resetUrl.toString());
      if (!result.ok) {
        setFormError(result.error?.message || "The recovery email could not be sent. Please retry.");
        return;
      }
      setSent(true);
    } catch {
      setFormError("The recovery email could not be sent. Check your connection and retry.");
    }
  };

  return (
    <AuthLayout
      icon={Mail}
      title="Recover workspace access"
      subtitle="Request a secure link to choose a new password."
      footer={
        <Link to={loginHref} className="font-medium text-[var(--company-action)] hover:underline">
          <ArrowLeft className="mr-1 inline h-3 w-3" />Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div role="status" className="rounded-xl border border-emerald-300/15 bg-emerald-300/[0.05] p-4 text-sm leading-6 text-emerald-800 dark:text-emerald-100">
          Your request was accepted. If an account exists, check your inbox and spam for a recovery link. EYLO cannot confirm delivery; retry later if it does not arrive. This message is the same for every address.
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && (
            <div role="alert" aria-live="polite" className="rounded-lg border border-red-400/15 bg-red-400/[0.06] p-3 text-sm text-red-700 dark:text-red-200">
              {formError}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="email" className="text-[var(--company-ink)]">Email address</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <Input id="email" type="email" autoComplete="email" autoFocus placeholder="you@example.com"
                className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
                aria-invalid={Boolean(errors.email)} disabled={isSubmitting} {...register("email")} />
            </div>
            {errors.email && <p role="alert" className="text-xs text-[var(--company-error)]">{errors.email.message}</p>}
          </div>

          <Button type="submit" className="h-12 w-full rounded-xl font-semibold" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />Sending secure link…</> : "Send password-reset link"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
