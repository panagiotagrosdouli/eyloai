import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import BrandLogo from "@/components/brand/BrandLogo";

export default function AuthLayout({
  icon: Icon,
  title,
  subtitle = "",
  footer = null,
  children,
}) {
  return (
    <main className="eylo-company eylo-company-auth min-h-screen bg-[var(--company-soft)] text-[var(--company-ink)]">
      <section className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center" aria-label="EYLO home">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              to="/discover"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--company-muted)] transition-colors hover:text-slate-950"
            >
              <ArrowLeft size={13} aria-hidden="true" /> Explore evidence
            </Link>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[27rem]">
            <div className="mb-7">
              {Icon && (
                <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] text-[var(--company-ink)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              )}

              <h1 className="font-heading text-3xl font-semibold tracking-[-0.035em] text-[var(--company-ink)] sm:text-4xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-3 text-sm leading-6 text-[var(--company-muted)]">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-6 shadow-[0_14px_42px_-32px_rgba(15,23,42,0.28)] sm:p-8">
              {children}
            </div>

            {footer && (
              <div className="mt-6 text-center text-sm text-[var(--company-muted)]">
                {footer}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
