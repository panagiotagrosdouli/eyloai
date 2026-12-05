import { Link } from "react-router-dom";
import ProductEcosystem from "@/components/marketing/ProductEcosystem";
import ThemeToggle from "@/components/marketing/ThemeToggle";
import "@/pages/landing.css";

/** Public-facing index of established EYLO workflows. The signed-in directory
 * remains the complete catalogue, including specialist and gated tools. */
export default function PublicProductDirectory() {
  return (
    <div className="eylo-company min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <a
        href="#public-products"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--company-surface)] focus:px-4 focus:py-3"
      >
        Skip to products
      </a>
      <header className="border-b border-[var(--company-border)] bg-[var(--company-surface)]">
        <div className="mx-auto flex max-w-[1350px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-9">
          <Link to="/" aria-label="EYLO home">
            <img
              src={import.meta.env.BASE_URL + "brand/eylo-light.svg"}
              alt="EYLO"
              width="130"
              height="38"
              className="company-brand h-9 w-auto"
            />
          </Link>
          <nav aria-label="Public pages" className="flex items-center gap-3 text-sm font-semibold">
            <Link to="/discover" className="hidden min-h-11 items-center sm:inline-flex">Discover research</Link>
            <ThemeToggle />
            <Link to="/register" className="company-primary inline-flex min-h-11 items-center rounded-lg px-4">
              Create a workspace
            </Link>
          </nav>
        </div>
      </header>
      <main id="public-products" tabIndex={-1}>
        <section className="border-b border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-14 sm:px-9 sm:py-20 lg:px-16">
          <div className="mx-auto max-w-[1350px]">
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]">The EYLO platform</p>
            <h1 className="mt-4 max-w-4xl text-[clamp(2.5rem,6vw,5rem)] font-bold leading-[1.02] tracking-[-.06em]">
              Tools for the work around research.
            </h1>
            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <p className="max-w-2xl text-base leading-7 text-[var(--company-muted)] sm:text-lg sm:leading-8">
                Start with a question. Find relevant work, keep your projects and notes together, and make progress at a pace that suits you.
              </p>
              <p className="max-w-xs text-xs leading-5 text-[var(--company-muted)]">
                Browse public research without an account. Create a workspace to save and organize your work.
              </p>
            </div>
          </div>
        </section>
        <ProductEcosystem mode="directory" />
      </main>
      <footer className="border-t border-[var(--company-border)] px-5 py-8 sm:px-9 lg:px-16">
        <div className="mx-auto flex max-w-[1350px] flex-col gap-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <Link to="/" className="font-semibold tracking-[.16em]">EYLO</Link>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[var(--company-muted)]">
            <Link to="/company">About</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
