import React, { useState } from "react";
import { useAppCopy } from "@/hooks/useAppCopy";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User, UserPlus, Mail, Lock, Loader2, ShieldCheck } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { useAuth } from "@/lib/AuthContext";
import { getSafeRedirect } from "@/lib/auth/safeRedirect";
import { registrationSchema } from "@/lib/validation/auth";

export default function Register() {
  const { copy, language } = useAppCopy();
  const navigate = useNavigate();
  const { signUp } = useAuth();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const [formError, setFormError] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { fullName: "", email: String(state?.email ?? ""), password: "", confirmPassword: "" },
  });

  const destination = getSafeRedirect(searchParams.get("from"));
  const loginHref = destination === "/home"
    ? "/login"
    : `/login?from=${encodeURIComponent(destination)}`;

  const onSubmit = async ({ fullName, email, password }) => {
    setFormError("");
    const callbackUrl = new URL(`${import.meta.env.BASE_URL}auth/callback`, window.location.origin);
    callbackUrl.searchParams.set("from", destination);

    try {
      const result = await signUp(email, password, {
        emailRedirectTo: callbackUrl.toString(),
        full_name: fullName.trim(),
      });
      if (!result.ok) {
        setFormError(result.error?.message || "Registration could not be completed.");
        return;
      }
      // Email confirmation is not always enabled. Only promise a confirmation
      // message when the provider did not issue a valid session.
      if (result.data?.session) {
        navigate(destination, { replace: true });
        return;
      }
      setSentEmail(email);
    } catch {
      setFormError("We could not contact the account service. Please retry.");
    }
  };

  if (sentEmail) {
    return (
      <AuthLayout
        icon={Mail}
        title={copy("Confirm your email")}
        subtitle={language === "el" ? `Δες το ${sentEmail} για τον σύνδεσμο επιβεβαίωσης.` : `Check ${sentEmail} for an EYLO confirmation link.`}
        footer={<Link to={loginHref} className="font-medium text-[var(--company-action)] hover:underline">{copy("Back to sign in")}</Link>}
      >
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
          {copy("The account service accepted your request, but it cannot confirm email delivery. Check your inbox and spam folder. If no link arrives, try again later or contact EYLO support.")}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title={copy("Create your private workspace")}
      subtitle={copy("Save evidence, keep project context and continue where you left off.")}
      footer={
        <>
          {copy("Already have a workspace?")}{" "}
          <Link to={loginHref} className="font-medium text-[var(--company-action)] hover:underline">{copy("Sign in")}</Link>
        </>
      }
    >
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] p-4 text-sm leading-6 text-[var(--company-ink)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--company-action)]" aria-hidden="true" />
        <p>{copy("Your email confirms access to saved evidence and projects. Public discovery remains available without an account.")}</p>
      </div>

      {formError && (
        <div role="alert" aria-live="polite" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {copy(formError)}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="fullName" className="text-[var(--company-ink)]">{copy("Preferred name")}</Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="fullName" type="text" autoComplete="name" autoFocus placeholder="Alex Morgan"
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              aria-invalid={Boolean(errors.fullName)} disabled={isSubmitting} {...register("fullName")} />
          </div>
          {errors.fullName && <p role="alert" className="text-xs text-red-700">{copy(errors.fullName.message)}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="text-[var(--company-ink)]">{copy("Email address")}</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com"
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              aria-invalid={Boolean(errors.email)} disabled={isSubmitting} {...register("email")} />
          </div>
          {errors.email && <p role="alert" className="text-xs text-red-700">{copy(errors.email.message)}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-[var(--company-ink)]">{copy("Password")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="password" type="password" autoComplete="new-password" placeholder="••••••••"
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              aria-invalid={Boolean(errors.password)} disabled={isSubmitting} {...register("password")} />
          </div>
          {errors.password && <p role="alert" className="text-xs text-red-700">{copy(errors.password.message)}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword" className="text-[var(--company-ink)]">{copy("Confirm password")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <Input id="confirmPassword" type="password" autoComplete="new-password" placeholder="••••••••"
              className="h-12 border-[var(--company-border)] bg-[var(--company-surface)] pl-10 text-[var(--company-ink)]"
              aria-invalid={Boolean(errors.confirmPassword)} disabled={isSubmitting} {...register("confirmPassword")} />
          </div>
          {errors.confirmPassword && <p role="alert" className="text-xs text-red-700">{copy(errors.confirmPassword.message)}</p>}
        </div>

        <Button type="submit" className="h-12 w-full rounded-xl font-semibold shadow-sm" disabled={isSubmitting}>
          {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />{copy("Creating workspace…")}</> : copy("Create private workspace")}
        </Button>
      </form>
    </AuthLayout>
  );
}
