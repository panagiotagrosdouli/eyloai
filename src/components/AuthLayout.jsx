import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import "./auth-stage.css";
import BrandLogo from "@/components/brand/BrandLogo";
import ProductIdentityRail from "@/components/marketing/ProductIdentityRail";

export default function AuthLayout({
  icon: _icon = null,
  title,
  subtitle = "",
  footer = null,
  children,
}) {
  return (
    <main data-auth-surface="true" className="eylo-company eylo-company-auth min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <div className="auth-stage">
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
              <ArrowLeft size={13} aria-hidden="true" /> Explore evidence
            </Link>
          </div>
        </div>

        <div className="flex flex-1 items-center py-8">
          <div className="eylo-auth-panel mx-auto w-full min-w-0 max-w-[29rem]">
            <div className="eylo-auth-panel-heading mb-7">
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
