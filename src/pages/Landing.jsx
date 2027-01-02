import '@/components/layout/premium-public-surfaces.css';
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Languages, Menu, Search, X } from "lucide-react";
import EvidenceConvergence from "@/components/marketing/EvidenceConvergence";
import ProductEcosystem from "@/components/marketing/ProductEcosystem";
import StartWithEmail from "@/components/marketing/StartWithEmail";
import ThemeToggle from "@/components/marketing/ThemeToggle";
import WhatEyloDoes from "@/components/marketing/WhatEyloDoes";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";
import { useInterfaceLocale } from "@/hooks/useInterfaceLocale";
import { saveInterfaceLocale } from "@/lib/interface-locale.mjs";
import { WORLD_LANGUAGES } from "@/lib/world-languages.mjs";
import { landingCopy } from "@/lib/landing-copy.mjs";
import "./landing.css";
import "./landing-stage.css";

const companyLinks = [
  { to: "/company", label: "About EYLO" },
  { to: "/company/what-we-do", label: "What we do" },
  { to: "/company/vision", label: "Our vision" },
  { to: "/company/careers", label: "Careers" },
];

export default function Landing() {
  const navigate = useNavigate();
  const { locale } = useInterfaceLocale();
  const [temporaryLanguage, setTemporaryLanguage] = useState(null);
  const language = temporaryLanguage || (locale === "el" ? "el" : "en");
  const copy = text => landingCopy(language, text);
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  const [researchQuery, setResearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false),
    menuButton = useRef(null);
  useEffect(() => {
    if (!menuOpen) return;
    const escape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [menuOpen]);
  return (
    <div lang={temporaryLanguage || locale} className="eylo-company premium-landing min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[var(--company-surface)] focus:px-4 focus:py-3 focus:shadow-lg"
      >
        {copy("Skip to content")}
      </a>
      <header className="sticky top-0 z-50 border-b border-[var(--company-border)] bg-[var(--company-surface)]">
        <div className="mx-auto flex h-[68px] max-w-[1480px] items-center justify-between gap-3 px-5 sm:px-9 lg:px-16">
          <Link to="/" aria-label="EYLO home" className="inline-flex shrink-0">
            <img
              src={import.meta.env.BASE_URL + "brand/eylo-light.svg"}
              alt="EYLO"
              width="148"
              height="43"
              fetchPriority="high"
              className="company-brand h-9 w-auto sm:h-[42px]"
            />
          </Link>
          <nav
            aria-label="Company navigation"
            className="hidden items-center gap-6 text-[13px] font-medium text-[var(--company-muted)] xl:flex"
          >
            <Link to="/discover">{copy("Research")}</Link>
            <a href="#how-it-works">EYRA</a>
            <a href="#ecosystem">{copy("Products")}</a>
            <Link to="/careers">{copy("Opportunities")}</Link>
            <Link to="/plans">{copy("Pricing")}</Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <label className="language-select is-compact">
              <Languages size={18} aria-hidden="true" />
              <span className="sr-only">{language === "el" ? "Γλώσσα" : "Language"}</span>
              <select translate="no" value={temporaryLanguage || locale}
                onChange={event => {
                  const next = event.target.value;
                  setTemporaryLanguage(saveInterfaceLocale(next) ? null : next);
                }}>
                {WORLD_LANGUAGES.map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
              </select>
            </label>
            <ThemeToggle />
            <Link
              to="/login"
              className="hidden min-h-10 items-center px-3 text-[13px] font-medium sm:inline-flex"
            >
              {copy("Log in")}
            </Link>
            <Link
              to="/register"
              className="hidden min-h-10 items-center gap-2 rounded-xl company-primary px-3 text-xs font-semibold text-white transition sm:inline-flex sm:px-5 sm:text-[13px]"
            >
              {copy("Get started")}
            </Link>
            <button
              type="button"
              ref={menuButton}
              aria-label={copy(menuOpen ? "Close menu" : "Open menu")}
              aria-expanded={menuOpen}
              aria-controls="company-mobile-nav"
              onClick={() => setMenuOpen((value) => !value)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--company-border)] xl:hidden"
            >
              {menuOpen ? (
                <X size={19} aria-hidden="true" />
              ) : (
                <Menu size={19} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        <nav
          id="company-mobile-nav"
          aria-label="Mobile navigation"
          hidden={!menuOpen}
          className={`${menuOpen ? "grid" : "hidden"} eylo-public-mobile-nav max-h-[65dvh] overflow-y-auto overscroll-contain gap-1 border-t border-[var(--company-border)] bg-[var(--company-surface)] px-5 py-4 text-sm font-medium xl:hidden`}
        >
          <a href="#what-eylo-does" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("What EYLO does")}</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("What EYRA does")}</a>
          <a href="#ecosystem" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Products")}</a>
          <Link to="/discover" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Research")}</Link>
          <Link to="/careers" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Opportunities")}</Link>
          <Link to="/company" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Company")}</Link>
          <Link to="/plans" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Pricing")}</Link>
          <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Log in")}</Link>
          <Link to="/register" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Get started")}</Link>
          <Link to={signedIn ? "/home?eyra=open" : "/register?from=%2Fhome%3Feyra%3Dopen"} onClick={() => setMenuOpen(false)} className="rounded-lg p-3">{copy("Open EYRA")}</Link>
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section id="about" className="stage-hero">
          <div className="stage-hero-words">
            <h1>{copy("From question to paper.")}</h1>
            <form className="stage-search" role="search" onSubmit={(event) => { event.preventDefault(); const q = researchQuery.trim(); if (q) navigate("/discover?q=" + encodeURIComponent(q)); }}>
              <label htmlFor="landing-research-query" className="sr-only">{copy("What are you researching?")}</label>
              <input id="landing-research-query" aria-describedby="public-query-notice" type="search" required value={researchQuery} onChange={(event) => setResearchQuery(event.target.value)} placeholder={copy("What are you researching?")} />
              <button type="submit"><Search size={20} aria-hidden="true" /> {copy("Search")}</button>
            </form>
            <p id="public-query-notice">{copy("Use public search terms only. Your query is sent to external research providers.")}</p>
          </div>
          <EvidenceConvergence label={copy("Five scholarly indexes feed EYRA, which leads to your project")} />
        </section>
        <WhatEyloDoes copy={copy} />
        <section id="how-it-works" aria-labelledby="eyra-heading" className="stage-eyra scroll-mt-16">
          <header>
            <h2 id="eyra-heading">{copy("Think further with EYRA.")}</h2>
            <Link to={publicWorkspaceHref("/home?eyra=open", signedIn)}>{copy("Open EYRA")}</Link>
          </header>
          <figure className="stage-eyra-logo">
            <img src={import.meta.env.BASE_URL + "brand/eyra-identity-light.webp"} alt="EYRA" width="480" height="162" loading="lazy" decoding="async" className="h-auto max-h-none w-full object-contain" />
          </figure>
        </section>
        <ProductEcosystem copy={copy} />
        <StartWithEmail copy={copy} signedIn={signedIn} />
        <section
          id="getting-started"
          className="bg-[var(--company-soft)] px-5 py-12 sm:px-9 lg:px-16"
        >
          <div className="mx-auto max-w-[900px]">
            <details className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">
                {copy("Can I explore before creating an account?")}
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--company-muted)]">{copy("Yes. You can search public research before creating an account. Saving sources, organizing them in a project, and using EYRA require an account. EYRA availability depends on the current service configuration.")}</p>
            </details>
            <details className="mt-3 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">{copy("Does EYRA verify scientific conclusions?")}</summary>
              <p className="mt-3 text-sm leading-7 text-[var(--company-muted)]">{copy("EYRA can help organize and interpret retrieved records. A linked citation does not establish that a claim is correct or that the full text was checked. Read original sources and evaluate methods and limitations yourself.")}</p>
            </details>
            <details className="mt-3 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">{copy("Can I subscribe to a paid plan?")}</summary>
              <p className="mt-3 text-sm leading-7 text-[var(--company-muted)]">{copy("EYLO offers paid Pro and Founder plans, with Institution access available through a tailored arrangement. Checkout availability depends on the deployment billing configuration.")} <Link to="/plans" className="font-semibold underline">{copy("Review plans and availability.")}</Link></p>
            </details>
          </div>
        </section>
      </main>
      <aside aria-label="Public beta status" className="border-b border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-3 text-sm text-[var(--company-muted)] sm:px-9 lg:px-16">
        <div className="mx-auto flex max-w-[1480px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          {temporaryLanguage && <span role="status">{language === "el" ? "Η επιλογή ισχύει μόνο σε αυτή τη σελίδα." : "Language applies to this page only."}</span>}
          <p><strong className="text-[var(--company-ink)]">{copy("EYLO Public Beta.")}</strong> {copy("Features and provider availability vary; some workflows are under review.")}</p>
          <Link to="/company/vision" className="font-semibold underline underline-offset-4">{copy("Read scope and limitations")}</Link>
        </div>
      </aside>
      <footer className="eylo-public-footer border-t border-[var(--company-border)] px-5 pb-8 pt-12 sm:px-9 lg:px-16">
        <div className="mx-auto max-w-[1350px]">
          <div className="grid gap-8 pb-10 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div>
              <Link to="/" aria-label="EYLO home" className="inline-flex">
                <img
                  src={import.meta.env.BASE_URL + "brand/eylo-light.svg"}
                  alt="EYLO"
                  width="130"
                  height="38"
                  loading="lazy"
                  decoding="async"
                  className="company-brand h-[38px] w-auto"
                />
              </Link>
              <p className="mt-5 max-w-xs text-sm leading-7 text-[var(--company-muted)]">
                {copy("Research, learning and collaboration.")}
              </p>
            </div>
            <FooterGroup title={copy("The platform")}>
              <Link to="/start">{copy("Getting started")}</Link>
              <Link to="/discover">{copy("Discover research")}</Link>
              <a href="#ecosystem">{copy("Explore products")}</a>
              <Link to="/plans">{copy("Plans & Premium")}</Link>
              <Link to="/login">{copy("Log in")}</Link>
            </FooterGroup>
            <FooterGroup title={copy("The company")}>
              {companyLinks.map((item) => (
                <Link key={item.to} to={item.to}>
                  {copy(item.label)}
                </Link>
              ))}
            </FooterGroup>
            <FooterGroup title={copy("Let’s connect")}>
              <Link to="/contact">{copy("Contact EYLO")}</Link>
              <Link to="/academics">{copy("Find researchers")}</Link>
              <Link to={publicWorkspaceHref("/home", signedIn)}>{copy("Create a workspace")}</Link>
              <a href="#how-it-works">{copy("What EYRA does")}</a>
            </FooterGroup>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--company-border)] pt-6 text-xs text-[var(--company-muted)]">
            <p>© {new Date().getFullYear()} EYLO</p>
            <p>{copy("Where knowledge moves forward.")}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
function FooterGroup({ title, children }) {
  return (
    <nav
      aria-label={title}
      className="flex min-w-0 flex-col items-start gap-2 text-sm text-[var(--company-muted)]"
    >
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-[.12em] text-[var(--company-muted)]">
        {title}
      </h2>
      {children}
    </nav>
  );
}
