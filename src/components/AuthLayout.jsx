import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, FolderOpen, Search } from "lucide-react";
import BrandLogo from "@/components/brand/BrandLogo";

export default function AuthLayout({
  icon: Icon,
  title,
  subtitle = "",
  footer = null,
  children,
}) {
  return (
    <main className="eylo-company eylo-company-auth relative min-h-screen overflow-hidden bg-[var(--company-surface)] text-[var(--company-ink)]">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(50,112,173,0.06),transparent_58%)]"
        aria-hidden="true"
      />

      <section className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-8">
        <div className="eylo-auth-header flex items-center justify-between">
          <Link to="/" className="flex items-center" aria-label="EYLO home">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              to="/discover"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--company-muted)] transition-colors hover:text-[var(--company-ink)]"
            >
              <ArrowLeft size={13} aria-hidden="true" /> Explore evidence
            </Link>
          </div>
        </div>

        <div className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-[1fr_1fr] lg:gap-16 lg:py-12">
          <aside className="hidden rounded-3xl border border-[var(--company-border)] bg-[var(--company-soft)] p-10 lg:block" aria-label="About EYLO">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--company-muted)]">EYLO workspace</p>
            <h2 className="mt-4 font-heading text-4xl font-semibold tracking-tight">Your research keeps its thread.</h2>
            <p className="mt-4 text-sm leading-7 text-[var(--company-muted)]">Explore evidence, organize your work and return to your research context.</p>
            <div className="mt-8 space-y-5">
              {[{ icon: Search, label: "Discover scholarly evidence" }, { icon: BookOpen, label: "Keep your reading organized" }, { icon: FolderOpen, label: "Connect evidence to projects" }].map(({ icon: FeatureIcon, label }) => (
                <div key={label} className="flex items-center gap-3 text-sm font-medium">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)]"><FeatureIcon size={18} aria-hidden="true" /></span>
                  {label}
                </div>
              ))}
            </div>
          </aside>
          <div className="mx-auto w-full min-w-0 max-w-[29rem]">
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
                <p className="mt-3 break-words text-sm leading-6 text-[var(--company-muted)]">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="eylo-auth-card rounded-[1.5rem] border border-[var(--company-border)] bg-[var(--company-soft)] p-6 shadow-[0_24px_70px_-42px_rgba(15,23,42,0.30)] sm:p-8">
              {children}
            </div>

            {footer && (
              <div className="mt-6 break-words text-center text-sm leading-6 text-[var(--company-muted)]">
                {footer}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
