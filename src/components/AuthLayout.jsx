import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import EvidenceConvergence from "@/components/marketing/EvidenceConvergence";
import "./auth-stage.css";
import { useAppCopy } from "@/hooks/useAppCopy";
import BrandLogo from "@/components/brand/BrandLogo";
import ProductIdentityRail from "@/components/marketing/ProductIdentityRail";

export default function AuthLayout({
  icon: Icon,
  title,
  subtitle = "",
  footer = null,
  children,
}) {
  const { copy, language } = useAppCopy();
  return (
    <main lang={language} data-auth-surface="true" className="eylo-company eylo-company-auth min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <div className="auth-stage">
        <aside className="auth-stage-aside" aria-label="About EYLO">
          <h2>{copy('Your research keeps its thread.')}</h2>
          <p>{copy('Explore evidence, organize your work and return to your research context.')}</p>
          <EvidenceConvergence
            label={copy("Five scholarly indexes feed EYRA, which leads to your project")}
            project={copy("Your project")}
            caption={copy("Discovery searches public scholarly indexes. EYRA helps you reason about what you keep.")}
          />
        </aside>
        <section className="auth-stage-main px-5 py-6 sm:px-10">
        <div className="eylo-auth-header eylo-auth-topbar flex items-center justify-between">
          <Link to="/" className="eylo-auth-brand flex items-center" aria-label="EYLO home">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <div className="eylo-auth-topbar-actions flex items-center gap-1">
            <ThemeToggle />
            <Link
              to="/discover"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--company-muted)] transition-colors hover:text-[var(--company-ink)]"
            >
              <ArrowLeft size={13} aria-hidden="true" /> {copy("Explore evidence")}
            </Link>
          </div>
        </div>

        <div className="flex flex-1 items-center py-8">
          <div className="eylo-auth-panel mx-auto w-full min-w-0 max-w-[29rem]">
            <div className="eylo-auth-panel-heading mb-7">
              {Icon && (
                <div className="eylo-auth-icon mb-5 grid h-11 w-11 place-items-center rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] text-[var(--company-ink)]">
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
              <div className="eylo-auth-footer mt-6 break-words text-center text-sm leading-6 text-[var(--company-muted)]">
                {footer}
              </div>
            )}
          </div>
        </div>
        <ProductIdentityRail compact />
        </section>
      </div>
    </main>
  );
}
