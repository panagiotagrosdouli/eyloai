import '@/components/layout/premium-public-surfaces.css';
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Layers3,
  Menu,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import LandingPreview from "@/components/marketing/LandingPreview";
import ProductEcosystem from "@/components/marketing/ProductEcosystem";
import ThemeToggle from "@/components/marketing/ThemeToggle";
import EvidenceJourneyNav from "@/components/journey/EvidenceJourneyNav";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";
import "./landing.css";

const audiences = [
  {
    label: "For students",
    icon: GraduationCap,
    title: "Start with a stronger foundation.",
    body: "Explore a topic, build a reading list and turn scattered notes into a clearer plan for your next assignment or project.",
    outcome: "From a new subject to a focused starting point.",
    destination: "/learn",
    action: "Explore learning tools",
  },
  {
    label: "For academics",
    icon: UsersRound,
    title: "Keep ideas and evidence connected.",
    body: "Bring literature, teaching preparation and project planning into a more coherent research workflow.",
    outcome: "From a collection of sources to a useful body of work.",
    destination: "/library",
    action: "Build your research library",
  },
  {
    label: "For researchers",
    icon: FlaskConical,
    title: "Move the question forward.",
    body: "Find relevant work, explore the people behind it and organize the evidence and tasks around your research question.",
    outcome: "From discovery to a considered next step.",
    destination: "/projects",
    action: "Create a research project",
  },
];
const capabilities = [
  {
    number: "01",
    title: "Discover",
    subtitle: "Find the evidence that matters.",
    body: "Explore source-linked research, researchers and opportunities across disciplines. Follow original records and build a starting point you can investigate.",
    icon: Search,
    link: "/discover",
    cta: "Explore discovery",
  },
  {
    number: "02",
    title: "Decide",
    subtitle: "Keep both sides of the evidence.",
    body: "Tag sources as supporting, challenging or contextual. Record the alternatives, criteria and rationale beside the project decision.",
    icon: Layers3,
    link: "/projects",
    workspace: true,
    cta: "Start a project",
  },
  {
    number: "03",
    title: "Advance",
    subtitle: "Give your next step a home.",
    body: "Bring sources, notes, projects and tasks into your own workspace. Keep the decisions and next steps alongside the work that inspired them.",
    icon: FolderOpen,
    link: "/projects",
    workspace: true,
    cta: "Create your workspace",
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
    <div className="eylo-company premium-landing min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[var(--company-surface)] focus:px-4 focus:py-3 focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-50 border-b border-[var(--company-border)] bg-[var(--company-surface)] backdrop-blur-xl">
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
            <a href="#ecosystem">Products</a>
            <Link to="/discover">Research</Link>
            <Link to="/careers">Opportunities</Link>
            <Link to="/company">Company</Link>
            <Link to="/plans">Pricing</Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Link
              to="/login"
              className="hidden min-h-10 items-center px-3 text-[13px] font-medium sm:inline-flex"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="hidden min-h-10 items-center gap-2 rounded-xl company-primary px-3 text-xs font-semibold text-white transition sm:inline-flex sm:px-5 sm:text-[13px]"
            >
              Get started <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <button
              type="button"
              ref={menuButton}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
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
          <a href="#ecosystem" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Products</a>
          <Link to="/discover" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Research</Link>
          <Link to="/careers" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Opportunities</Link>
          <Link to="/company" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Company</Link>
          <Link to="/plans" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Pricing</Link>
          <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Log in</Link>
          <Link to="/register" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Get started</Link>
          <Link to="/register?from=%2Fhome%3Feyra%3Dopen" onClick={() => setMenuOpen(false)} className="rounded-lg p-3">Open EYRA</Link>
        </nav>
      </header>
      <aside aria-label="Public beta status" className="border-b border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-3 text-sm text-[var(--company-muted)] sm:px-9 lg:px-16">
        <div className="mx-auto flex max-w-[1480px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <p><strong className="text-[var(--company-ink)]">EYLO Public Beta.</strong> Features and provider availability vary; some workflows remain under review.</p>
          <Link to="/company/vision" className="font-semibold underline underline-offset-4">Read scope and limitations</Link>
        </div>
      </aside>
      <main id="main-content" tabIndex={-1}>
        <section id="about" className="premium-landing-hero overflow-hidden">
          <div className="mx-auto grid max-w-[1480px] items-center gap-8 px-5 pb-9 pt-9 sm:px-9 sm:pt-12 lg:min-h-[480px] lg:grid-cols-[.98fr_1.02fr] lg:gap-12 lg:px-16 lg:pb-12 lg:pt-12">
            <div className="relative z-10 min-w-0">
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--company-border)] bg-[var(--company-soft)] px-3 py-1.5 text-[11px] font-medium text-[var(--company-muted)]">
                Evidence to action
              </p>
              <h1 className="max-w-[660px] text-[clamp(2.2rem,4.5vw,4.6rem)] font-bold leading-[1.04] tracking-[-.068em]">
                Your research,
                <br />
                all in one place
                <span className="text-[#24AAF3]" aria-hidden="true">.</span>
              </h1>
              <p className="mt-4 max-w-[540px] text-base leading-[1.6] text-[var(--company-muted)] sm:text-xl">
                Find papers. Connect ideas. Move research forward.
              </p>
              <p className="mt-2 max-w-[540px] text-sm leading-6 text-[var(--company-muted)]">
                Find source-linked research, compare what it says, organize it in a project and decide what to do next.
              </p>
              <form className="eylo-landing-search mt-7" role="search" onSubmit={(event) => { event.preventDefault(); const q = researchQuery.trim(); if (q) navigate("/discover?q=" + encodeURIComponent(q)); }}>
                <label htmlFor="landing-research-query" className="mb-2 block text-sm font-semibold">What are you researching?</label>
                <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-2">
                  <input id="landing-research-query" type="search" required value={researchQuery} onChange={(event) => setResearchQuery(event.target.value)} placeholder="Search papers, topics, questions…" className="min-h-12 min-w-0 flex-1 bg-transparent px-3 text-sm text-[var(--company-ink)]" />
                  <button type="submit" className={primary}>Search <Search size={16} aria-hidden="true" /></button>
                </div>
              </form>
              <div className="eylo-landing-actions mt-4 flex flex-wrap gap-2">
                <Link to="/academics" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">Find researchers</Link>
                <Link to="/careers" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">Find opportunities</Link>
                <a href="#ecosystem" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">Explore products</a>
                <Link to="/register" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold">Create a workspace</Link>
                <Link to="/register?from=%2Fhome%3Feyra%3Dopen" className={primary}>Open EYRA <ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-[var(--company-muted)]">
                {audiences.map(({ label, icon: Icon }) => (
                  <span key={label} className="inline-flex items-center gap-2">
                    <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
                    {label.replace("For ", "")}
                  </span>
                ))}
              </div>
            </div>
            <div className="premium-landing-preview"><LandingPreview /><p className="premium-preview-caption">Interactive product walkthrough · illustrative, not your saved workspace</p></div>
          </div>
        </section>
        <section className="px-5 py-8 sm:px-9 lg:px-16" aria-labelledby="journey-heading">
          <div className="mx-auto max-w-[1480px]">
            <div className="mb-4">
              <p className={tag}>One continuous workflow</p>
              <h2 id="journey-heading" className="mt-2 text-xl font-semibold tracking-tight">Move from evidence to a next step</h2>
            </div>
            <EvidenceJourneyNav />
          </div>
        </section>
        <ProductEcosystem />
        <section
          id="how-it-works"
          tabIndex={-1}
          className="scroll-mt-24 bg-[var(--company-soft)] px-5 py-9 sm:px-9 sm:py-12 lg:px-16"
        >
          <div id="features" className="mx-auto max-w-[1350px]">
            <p className={tag}>One connected workspace</p>
            <div className="mt-4 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <h2 className="max-w-2xl text-[clamp(2.1rem,4vw,3.6rem)] font-bold leading-[1.1] tracking-[-.055em]">
                Find it. Think it through. Move it forward.
              </h2>
              <p className="max-w-md text-sm leading-7 text-[var(--company-muted)]">
                Choose your next step.
              </p>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-3">
              {capabilities.map(({ number, title, subtitle, body, icon: Icon, link: destination, workspace, cta }) => (
                <article
                  key={title}
                  className="eylo-landing-feature flex flex-col rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-6 sm:p-7"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--company-tint)] text-[var(--company-ink)]">
                      <Icon size={21} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <span className="text-xs text-[var(--company-muted)]">{number}</span>
                  </div>
                  <p className="mt-6 text-xs font-semibold uppercase tracking-[.12em] text-[var(--company-muted)]">
                    {title}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold tracking-[-.03em]">
                    {subtitle}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[var(--company-muted)]">
                    {body}
                  </p>
                  <p className="mt-auto pt-4 text-sm leading-6 text-[var(--company-muted)]">
                    <Link to={workspace ? publicWorkspaceHref(destination, signedIn) : destination} className="inline-flex min-h-11 items-center gap-2 font-semibold">{cta} <ArrowRight size={15} aria-hidden="true" /></Link>
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section
          id="why-eylo"
          tabIndex={-1}
          className="scroll-mt-24 px-5 py-16 sm:px-9 sm:py-20 lg:px-16"
        >
          <div className="mx-auto grid max-w-[1350px] gap-8 md:grid-cols-[1.1fr_.9fr] md:items-center">
            <div>
              <p className={tag}>Why EYLO</p>
              <h2 className="mt-4 max-w-2xl text-[clamp(2rem,3.8vw,3.3rem)] font-bold leading-[1.12] tracking-[-.05em]">
                Your research keeps its thread.
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--company-muted)]">
                Keep sources, notes and decisions together.
              </p>
            </div>
            <div id="who-its-for" className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-soft)] p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-[var(--company-muted)]">
                Made for curious minds
              </p>
              <h3 className="mt-4 text-lg font-semibold leading-8">
                Students. Academics. Researchers.
              </h3>
              <p className="mt-2 text-sm leading-6 text-[var(--company-muted)]">
                <Link to="/start" className="font-semibold underline underline-offset-4">Choose your workflow →</Link>
              </p>
            </div>
          </div>
          <div className="mx-auto mt-8 grid max-w-[1350px] gap-3 md:grid-cols-3" aria-label="Choose a research workflow">
            {audiences.map(({label, icon: Icon, title, body, outcome, destination, action}) => (
              <article key={label} className="eylo-landing-feature flex flex-col rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-6">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--company-muted)]"><Icon size={18} aria-hidden="true" />{label}</p>
                <h3 className="mt-4 text-xl font-semibold tracking-tight">{title}</h3>
                <p className="mt-3 flex-1 text-sm leading-6 text-[var(--company-muted)]">{body}</p>
                <p className="mt-4 text-xs leading-5 text-[var(--company-muted)]">{outcome}</p>
                <Link to={publicWorkspaceHref(destination, signedIn)} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-sm">{action}<ArrowRight size={15} aria-hidden="true" /></Link>
                {!signedIn && <p className="text-xs text-[var(--company-muted)]">Account required for saved work.</p>}
              </article>
            ))}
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
              <p className={tag}>Your next question starts somewhere</p>
              <h2 className="mt-3 max-w-2xl text-[clamp(1.8rem,3.4vw,3rem)] font-bold leading-[1.1] tracking-[-.05em]">
                Start exploring. Keep moving.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--company-muted)]">
                Explore without an account.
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
                  className="company-brand h-[38px] w-auto"
                />
              </Link>
              <p className="mt-5 max-w-xs text-sm leading-7 text-[var(--company-muted)]">
                Research, learning and collaboration.
              </p>
            </div>
            <FooterGroup title="The platform">
              <Link to="/start">Start here — simple guide</Link>
              <Link to="/discover">Discover research</Link>
              <a href="#ecosystem">Explore products</a>
              <a href="#how-it-works">How it works</a>
              <Link to="/register">Create a workspace</Link>
              <Link to="/plans">Plans & Premium</Link>
              <Link to="/login">Log in</Link>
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
              <a href="#who-its-for">Who it’s for</a>
            </FooterGroup>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--company-border)] pt-6 text-xs text-[var(--company-muted)]">
            <p>© {new Date().getFullYear()} EYLO</p>
            <p>For curious minds. Across disciplines.</p>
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
