import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, FolderKanban, Search } from "lucide-react";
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

        <div className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(20rem,0.82fr)] lg:gap-16">
          <div className="w-full max-w-[27rem] justify-self-center">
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

          <aside className="hidden max-w-xl justify-self-center lg:block" aria-label="How EYLO helps you move forward">
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]">A connected research workspace</p>
            <h2 className="mt-4 max-w-lg text-3xl font-semibold leading-[1.12] tracking-[-.045em] text-[var(--company-ink)] xl:text-[2.6rem]">
              Keep your thinking close to the evidence.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-[var(--company-muted)]">
              Start with a question, keep useful sources and project work together, and choose your next step with more context.
            </p>
            <ol className="mt-8 space-y-3">
              {[
                { label: "Explore", detail: "Find research and follow the source links.", Icon: Search },
                { label: "Organize", detail: "Save the work you want to return to.", Icon: BookOpen },
                { label: "Continue", detail: "Bring notes and plans into a workspace.", Icon: FolderKanban },
              ].map(({ label, detail, Icon }, index) => (
                <li key={label} className="flex items-center gap-4 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-4 shadow-[0_12px_30px_-28px_rgba(15,23,42,.35)]">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--company-tint)] text-[var(--company-ink)]"><Icon size={18} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[var(--company-ink)]">{label}</span><span className="mt-1 block text-xs leading-5 text-[var(--company-muted)]">{detail}</span></span>
                  <span className="text-xs tabular-nums text-[var(--company-muted)]">0{index + 1}</span>
                </li>
              ))}
            </ol>
            <Link to="/discover" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--company-ink)] underline decoration-[var(--company-border)] underline-offset-4 hover:decoration-current">
              Explore public research first <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>
    </main>
  );
}
