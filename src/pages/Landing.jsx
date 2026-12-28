import '@/components/layout/premium-public-surfaces.css';
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  FlaskConical,
  GraduationCap,
  Menu,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import LandingPreview from "@/components/marketing/LandingPreview";
import ProductEcosystem from "@/components/marketing/ProductEcosystem";
import ProductIdentityRail from "@/components/marketing/ProductIdentityRail";
import ThemeToggle from "@/components/marketing/ThemeToggle";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";
import { useInterfaceLocale } from "@/hooks/useInterfaceLocale";
import { saveInterfaceLocale } from "@/lib/interface-locale.mjs";
import { landingCopy } from "@/lib/landing-copy.mjs";
import "./landing.css";

const audiences = [
  {
    label: "For students",
    icon: GraduationCap,
    title: "Build your academic foundation.",
    body: "For students and lifelong learners: explore a topic, build a reading list and plan your next assignment.",
    outcome: "From a new subject to a focused starting point.",
    destination: "/learn",
    action: "Explore learning tools",
  },
  {
    label: "For academics",
    icon: UsersRound,
    title: "Connect teaching, scholarship and research.",
    body: "For professors and educators: organize literature, prepare teaching materials and plan scholarly projects.",
    outcome: "From a collection of sources to a useful body of work.",
    destination: "/library",
    action: "Build your research library",
  },
  {
    label: "For researchers",
    icon: FlaskConical,
    title: "Advance your next research question.",
    body: "For researchers across disciplines: discover relevant work, organize evidence and plan your next investigation.",
    outcome: "From discovery to a considered next step.",
    destination: "/projects",
    action: "Create a research project",
  },
];
const companyLinks = [
  { to: "/company", label: "About EYLO" },
  { to: "/company/what-we-do", label: "What we do" },
  { to: "/company/vision", label: "Our vision" },
  { to: "/company/careers", label: "Careers" },
];
const primary =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl company-primary px-6 text-sm font-semibold text-white transition hover:bg-[var(--company-soft)]";
const tag =
  "text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]";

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
    <div lang={language} className="eylo-company premium-landing min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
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
            <a href="#ecosystem">{copy("Products")}</a>
            <Link to="/discover">{copy("Research")}</Link>
            <Link to="/careers">{copy("Opportunities")}</Link>
            <Link to="/company">{copy("Company")}</Link>
            <Link to="/plans">{copy("Pricing")}</Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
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
              {copy("Get started")} <ArrowUpRight size={15} aria-hidden="true" />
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
      <aside aria-label="Public beta status" className="border-b border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-3 text-sm text-[var(--company-muted)] sm:px-9 lg:px-16">
        <div className="mx-auto flex max-w-[1480px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold">
            {language === "el" ? "Γλώσσα" : "Language"}
            <select className="min-h-11 rounded-lg border border-[var(--company-border)] bg-[var(--company-surface)] px-2 focus-visible:outline-2" value={language}
              onChange={event => {
                const next = event.target.value;
                setTemporaryLanguage(saveInterfaceLocale(next) ? null : next);
              }}>
              <option value="en">English</option>
              <option value="el">Ελληνικά</option>
            </select>
          </label>
          {temporaryLanguage && <span role="status">{language === "el" ? "Η επιλογή ισχύει μόνο σε αυτή τη σελίδα." : "Language applies to this page only."}</span>}
          <p><strong className="text-[var(--company-ink)]">{copy("EYLO Public Beta.")}</strong> {copy("Features and provider availability vary; some workflows are under review.")}</p>
          <Link to="/company/vision" className="font-semibold underline underline-offset-4">{copy("Read scope and limitations")}</Link>
        </div>
      </aside>
      <main id="main-content" tabIndex={-1}>
        <section id="about" className="premium-landing-hero overflow-hidden">
          <div className="mx-auto grid max-w-[1480px] items-center gap-8 px-5 pb-9 pt-9 sm:px-9 sm:pt-12 lg:min-h-[480px] lg:grid-cols-[.98fr_1.02fr] lg:gap-12 lg:px-16 lg:pb-12 lg:pt-12">
            <div className="relative z-10">
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--company-border)] bg-[var(--company-soft)] px-3 py-1.5 text-[11px] font-medium text-[var(--company-muted)]">
                {copy("RESEARCH · AI · PROJECTS")}
              </p>
              <h1 className="max-w-[660px] text-[clamp(2.8rem,4.5vw,4.6rem)] font-bold leading-[1.04] tracking-[-.068em]">
                {copy("Your research,")}
                <br />
                {copy("all in one place")}
                <span className="text-[#24AAF3]" aria-hidden="true">.</span>
              </h1>
              <p className="mt-4 max-w-[540px] text-base leading-[1.6] text-[var(--company-muted)] sm:text-xl">
                {copy("Find papers. Connect ideas. Move research forward.")}
              </p>
              <p className="mt-2 max-w-[540px] text-sm leading-6 text-[var(--company-muted)]">
                {copy("Discover research with original sources, think with EYRA and turn your evidence into a project you can keep building.")}
              </p>
              <form className="eylo-landing-search mt-7" role="search" onSubmit={(event) => { event.preventDefault(); const q = researchQuery.trim(); if (q) navigate("/discover?q=" + encodeURIComponent(q)); }}>
                <label htmlFor="landing-research-query" className="mb-2 block text-sm font-semibold">{copy("What are you researching?")}</label>
                <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-2">
                  <input id="landing-research-query" aria-describedby="public-query-notice" type="search" required value={researchQuery} onChange={(event) => setResearchQuery(event.target.value)} placeholder={copy("Search papers, topics, questions…")} className="min-h-12 min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--company-ink)]" />
                  <button type="submit" className={primary}>{copy("Search")} <Search size={16} aria-hidden="true" /></button>
                </div>
                <p id="public-query-notice" className="mt-2 text-sm leading-5 text-[var(--company-muted)]">{copy("Use public search terms only. Your query is sent to external research providers.")}</p>
              </form>
              <p className="mt-2 max-w-xl text-[11px] leading-5 text-[var(--company-muted)]">{copy("Your query is used to retrieve public scholarly records from connected indexes. Open the original publication and verify it before relying on a result.")}</p>
              <div className="eylo-landing-actions mt-4 flex flex-wrap gap-2">
                <Link to="/academics" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">{copy("Find researchers")}</Link>
                <Link to="/careers" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">{copy("Find opportunities")}</Link>
                <a href="#ecosystem" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">{copy("Explore products")}</a>
                <Link to={publicWorkspaceHref("/home", signedIn)} className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">{copy("Create a workspace")}</Link>
                <Link to={publicWorkspaceHref("/home?eyra=open", signedIn)} className={primary}>{copy("Open EYRA")} <ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-[var(--company-muted)]">
                {audiences.map(({ label, icon: Icon }) => (
                  <span key={copy(label)} className="inline-flex items-center gap-2">
                    <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
                    {copy(label).replace("For ", "")}
                  </span>
                ))}
              </div>
            </div>
            <div className="premium-landing-preview"><LandingPreview /><p className="premium-preview-caption">Interactive product walkthrough · illustrative, not your saved workspace</p></div>
          </div>
        </section>
        <section aria-label="Global research discovery" className="border-b border-[var(--company-border)] px-5 py-7 sm:px-9 lg:px-16">
          <div className="mx-auto grid max-w-[1350px] gap-4 md:grid-cols-[1.2fr_1fr_1fr] md:items-center">
            <div><p className={tag}>{copy("Across disciplines and borders")}</p><h2 className="mt-2 text-xl font-semibold tracking-tight">{copy("Find your next research connection.")}</h2></div>
            <Link to="/academics" className="flex min-h-20 items-center gap-3 rounded-xl border border-[var(--company-border)] p-4 hover:bg-[var(--company-soft)]"><UsersRound size={23} aria-hidden="true" /><span className="flex-1"><strong className="block text-sm">{copy("Discover researchers")}</strong><span className="text-xs text-[var(--company-muted)]">{copy("Explore authors and their research.")}</span></span><ArrowRight size={16} aria-hidden="true" /></Link>
            <Link to="/careers" className="flex min-h-20 items-center gap-3 rounded-xl border border-[var(--company-border)] p-4 hover:bg-[var(--company-soft)]"><GraduationCap size={23} aria-hidden="true" /><span className="flex-1"><strong className="block text-sm">{copy("Explore opportunities")}</strong><span className="text-xs text-[var(--company-muted)]">{copy("Find academic and research positions.")}</span></span><ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </section>
        <ProductIdentityRail />
        <ProductEcosystem />
        <section aria-labelledby="research-integrity-heading" className="px-5 py-10 sm:px-9 lg:px-16">
          <div className="mx-auto max-w-[1350px] border-y border-[var(--company-border)] py-8">
            <p className={tag}>{copy("Research integrity")}</p>
            <h2 id="research-integrity-heading" className="mt-2 text-2xl font-semibold tracking-tight">{copy("Evidence first. Researcher in control.")}</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div><h3 className="font-semibold">{copy("Traceable discovery")}</h3><p className="mt-2 text-sm leading-6 text-[var(--company-muted)]">{copy("Explore publication records and follow available links to original sources.")}</p><Link to="/discover" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold">{copy("Explore literature")} <ArrowRight size={15} aria-hidden="true" /></Link></div>
              <div><h3 className="font-semibold">{copy("Transparent analysis")}</h3><p className="mt-2 text-sm leading-6 text-[var(--company-muted)]">{copy("Inspect your data, choose statistical methods and retain analysis outputs for review.")}</p><Link to={publicWorkspaceHref("/labs/data", signedIn)} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold">{copy("Open Data Lab")} <ArrowRight size={15} aria-hidden="true" /></Link></div>
              <div><h3 className="font-semibold">{copy("AI with human judgment")}</h3><p className="mt-2 text-sm leading-6 text-[var(--company-muted)]">{copy("Use EYRA to support your work, not replace source verification or scientific judgment.")}</p><Link to="/company/vision" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold">{copy("Scope and limitations")} <ArrowRight size={15} aria-hidden="true" /></Link></div>
            </div>
          </div>
        </section>
        <section id="how-it-works" className="scroll-mt-24 px-5 py-10 sm:px-9 lg:px-16">
          <div className="mx-auto grid max-w-[1350px] gap-8 rounded-3xl border border-[var(--company-border)] bg-[var(--company-soft)] p-7 sm:p-12 md:grid-cols-[1.2fr_.8fr] md:items-center">
            <div><p className={tag}>{copy("EYRA · AI assistant")}</p><h2 className="mt-3 text-[clamp(2rem,4vw,3.5rem)] font-semibold leading-tight tracking-tight">{copy("Think further with EYRA.")}</h2><p className="mt-4 max-w-xl text-base leading-7 text-[var(--company-muted)]">{copy("Explore research questions, study with a lesson tutor and review your academic or professional CV. You stay in control of your work.")}</p><Link to={publicWorkspaceHref("/home?eyra=open", signedIn)} className={primary + " mt-6"}>{copy("Open EYRA")} <ArrowRight size={16} aria-hidden="true" /></Link></div>
            <div className="grid gap-4">
              <div className="overflow-hidden rounded-2xl bg-white p-4">
                <img src={import.meta.env.BASE_URL + "brand/eyra-identity-light.webp"} alt="EYRA" width="480" height="162" loading="lazy" decoding="async" className="h-auto max-h-32 w-full object-contain" />
              </div>
              <div className="grid gap-2">{["Research and evidence", "Personalized learning", "Academic and career development"].map(label => <div key={copy(label)} className="flex items-center gap-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 text-sm font-semibold"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#24AAF3]" />{copy(label)}</div>)}</div>
              <p className="text-xs leading-5 text-[var(--company-muted)]">Availability depends on service configuration. Review original sources and AI suggestions before relying on them.</p>
            </div>
          </div>
        </section>
        <section id="why-eylo" className="scroll-mt-24 px-5 py-10 sm:px-9 lg:px-16">
          <div id="who-its-for" className="mx-auto max-w-[1350px]">
            <h2 className="text-2xl font-semibold tracking-tight">{copy("For the global academic community.")}</h2>
            <div className="mt-5 grid gap-3 md:grid-cols-3">{audiences.map(({label, icon: Icon, title, body, destination, action}) => <Link key={copy(label)} to={publicWorkspaceHref(destination, signedIn)} className="eylo-landing-feature rounded-2xl border border-[var(--company-border)] p-6"><Icon size={24} aria-hidden="true" /><p className="mt-4 text-sm font-semibold">{copy(label)}</p><h3 className="mt-2 text-xl font-semibold">{copy(title)}</h3><p className="mt-3 text-sm leading-6 text-[var(--company-muted)]">{copy(body)}</p><span className="mt-4 inline-flex items-center gap-2 text-sm">{copy(action)}<ArrowRight size={15} aria-hidden="true" /></span></Link>)}</div>
          </div>
        </section>
        <section
          id="getting-started"
          className="bg-[var(--company-soft)] px-5 py-12 sm:px-9 lg:px-16"
        >
          <div className="mx-auto max-w-[900px]">
            <details className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">
                Can I explore before creating an account?
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--company-muted)]">
                Yes. You can search public research before creating an account.
                Saving sources, organizing them in a project, and using EYRA
                require an account. EYRA availability depends on the current
                service configuration.
              </p>
            </details>
            <details className="mt-3 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">Does EYRA verify scientific conclusions?</summary>
              <p className="mt-3 text-sm leading-7 text-[var(--company-muted)]">EYRA can help organize and interpret retrieved records. A linked citation does not establish that a claim is correct or that the full text was checked. Read original sources and evaluate methods and limitations yourself.</p>
            </details>
            <details className="mt-3 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6">
              <summary className="min-h-11 cursor-pointer text-base font-semibold">Can I subscribe to a paid plan?</summary>
              <p className="mt-3 text-sm leading-7 text-[var(--company-muted)]">EYLO is in early access. Paid plans are planned; no live payment is collected here. <Link to="/plans" className="font-semibold underline">Review plans and availability.</Link></p>
            </details>
          </div>
        </section>
        <section className="px-5 pb-16 sm:px-9 sm:pb-20 lg:px-16">
          <div className="mx-auto grid max-w-[1350px] gap-6 rounded-[24px] bg-[var(--company-tint)] px-6 py-9 sm:px-10 md:grid-cols-[1fr_auto] md:items-center lg:px-12">
            <div>
              <p className={tag}>{copy("Get started")}</p>
              <h2 className="mt-3 max-w-2xl text-[clamp(1.8rem,3.4vw,3rem)] font-bold leading-[1.1] tracking-[-.05em]">
                Make room for your next idea.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--company-muted)]">
                Explore research and discover potential collaborators without an account.
              </p>
            </div>
            <Link to="/discover" className={primary}>
              Explore EYLO <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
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
                Research, learning and collaboration.
              </p>
            </div>
            <FooterGroup title="The platform">
              <Link to="/start">Getting started</Link>
              <Link to="/discover">Discover research</Link>
              <a href="#ecosystem">{copy("Explore products")}</a>
              <Link to="/plans">Plans & Premium</Link>
              <Link to="/login">{copy("Log in")}</Link>
            </FooterGroup>
            <FooterGroup title="The company">
              {companyLinks.map((item) => (
                <Link key={item.to} to={item.to}>
                  {item.label}
                </Link>
              ))}
            </FooterGroup>
            <FooterGroup title="Let’s connect">
              <Link to="/contact">Contact EYLO</Link>
              <a href="#why-eylo">Why EYLO</a>
              <a href="#how-it-works">How it works</a>
              <a href="#who-its-for">Who it’s for</a>
            </FooterGroup>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--company-border)] pt-6 text-xs text-[var(--company-muted)]">
            <p>© {new Date().getFullYear()} EYLO</p>
            <p>Where knowledge moves forward.</p>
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
