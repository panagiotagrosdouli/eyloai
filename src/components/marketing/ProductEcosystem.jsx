import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Handshake,
  Search,
  Shapes,
} from "lucide-react";
import {
  CATEGORIES,
  FEATURED_PRODUCT_SLUGS,
  PUBLIC_DIRECTORY,
  matchesIntent,
} from "@/lib/product-directory.mjs";

const CATEGORY_COPY = {
  Research: "Discover evidence, explore research landscapes and develop your questions.",
  Workspace: "Keep projects, records and the practical details of your work connected.",
  Learning: "Build study plans, practice recall and continue learning at your own pace.",
  Funding: "Explore opportunities and prepare the work that helps you pursue them.",
  Collaboration: "Find colleagues, coordinate teams and move shared work forward.",
  "Specialized tools": "Focused workflows for specific planning, analysis and review tasks.",
};
const CATEGORY_ICONS = {
  Research: BookOpen,
  Workspace: FolderKanban,
  Learning: GraduationCap,
  Funding: BriefcaseBusiness,
  Collaboration: Handshake,
  "Specialized tools": FlaskConical,
};
const PUBLIC_PATHS = new Map([
  ["research-discovery", "/discover"],
  ["researchers", "/academics"],
  ["careers", "/careers"],
]);

export default function ProductEcosystem({ mode = "overview" }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const matches = useMemo(
    () =>
      PUBLIC_DIRECTORY.filter(
        (item) =>
          (category === "All" || item.category === category) &&
          matchesIntent(item, query),
      ),
    [category, query],
  );
  const groupedMatches = useMemo(
    () =>
      CATEGORIES.slice(1)
        .map((name) => ({
          name,
          Icon: CATEGORY_ICONS[name] || Shapes,
          description: CATEGORY_COPY[name],
          items: matches.filter((item) => item.category === name),
        }))
        .filter((group) => group.items.length),
    [matches],
  );
  const featuredItems = FEATURED_PRODUCT_SLUGS
    .map((slug) => PUBLIC_DIRECTORY.find((item) => item.slug === slug))
    .filter(Boolean);
  const featuredGroups = CATEGORIES.slice(1)
    .map((name) => ({
      name,
      Icon: CATEGORY_ICONS[name] || Shapes,
      description: CATEGORY_COPY[name],
      items: featuredItems.filter((item) => item.category === name),
    }))
    .filter((group) => group.items.length);

  function updateCategory(name) { setCategory(name); }

  if (mode === "overview") {
    return (
      <section
        id="ecosystem"
        aria-labelledby="ecosystem-heading"
        className="scroll-mt-24 px-5 py-16 sm:px-9 sm:py-20 lg:px-16"
      >
        <div className="mx-auto max-w-[1350px]">
          <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]">
            A connected set of tools for curious minds
          </p>
          <div className="mt-4 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <h2 id="ecosystem-heading" className="max-w-3xl text-[clamp(2rem,4vw,3.35rem)] font-bold leading-[1.1] tracking-[-.055em]">
                One question. A clearer next step.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--company-muted)] sm:text-base">
                Discover research, bring useful work together and make room for what comes next.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link to="/products" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--company-soft)]">
                Browse products <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link to="/register" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--company-action)] px-4 text-sm font-semibold text-[var(--company-on-action)] transition-colors hover:opacity-90">
                Create a workspace
              </Link>
            </div>
          </div>

          <div className="mt-9 grid gap-x-8 gap-y-10 border-y border-[var(--company-border)] py-2 sm:grid-cols-2 lg:grid-cols-4">
            {featuredGroups.map(({ name, Icon, description, items }) => (
              <section key={name} aria-label={`${name} products`} className="py-4">
                <div className="flex items-start gap-3">
                  <Icon size={17} strokeWidth={1.7} className="mt-0.5 shrink-0 text-[var(--company-muted)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold">{name}</h3>
                    <p className="mt-1 text-xs leading-5 text-[var(--company-muted)]">{description}</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 border-t border-[var(--company-border)] pt-3">
                  {items.map((item) => {
                    const publicPath = PUBLIC_PATHS.get(String(item.slug)) || "/products";
                    return (
                      <li key={item.slug}>
                        <Link to={publicPath || "/products"} className="group inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-[var(--company-ink)] underline decoration-[var(--company-border)] underline-offset-4 transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#237eb5]">
                          {item.title}<ArrowRight size={12} aria-hidden="true" className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <p className="mt-4 max-w-3xl text-xs leading-5 text-[var(--company-muted)]">
            Public discovery is open to explore. Workspace products require an account; additional tools are available from the signed-in directory.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="ecosystem"
      aria-labelledby="ecosystem-heading"
      className="scroll-mt-24 px-5 py-16 sm:px-9 sm:py-20 lg:px-16"
    >
      <div className="mx-auto max-w-[1350px]">
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]">
          One platform, many ways to move forward
        </p>
        <div className="mt-4 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <h2
              id="ecosystem-heading"
              className="max-w-3xl text-[clamp(2rem,4vw,3.35rem)] font-bold leading-[1.1] tracking-[-.055em]"
            >
              Explore the EYLO ecosystem.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--company-muted)] sm:text-base">
              Find a place for the work around your research: discovery, projects,
              writing, learning and the day-to-day details.
            </p>
          </div>
          <Link
            to="/register"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold transition hover:bg-[var(--company-soft)] md:self-auto"
          >
            Create a workspace <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 border-y border-[var(--company-border)] bg-[var(--company-soft)]/70 px-4 py-4 sm:px-5">
          <label
            htmlFor="public-product-search"
            className="mb-2 block text-sm font-semibold"
          >
            Find a product or task
          </label>
          <div className="relative max-w-2xl">
            <Search
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--company-muted)]"
            />
            <input
              id="public-product-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try literature review, study plan or funding…"
              className="min-h-12 w-full rounded-lg border border-[var(--company-border)] bg-[var(--company-surface)] pl-11 pr-4 text-sm text-[var(--company-ink)] placeholder:text-[var(--company-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#237eb5]"
            />
          </div>
          <div
            role="group"
            aria-label="Filter products by category"
            className="mt-4 flex gap-2 overflow-x-auto pb-1"
          >
            {CATEGORIES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => updateCategory(name)}
                className={`min-h-10 shrink-0 rounded-md border px-3.5 text-xs font-semibold transition ${
                  category === name
                    ? "border-[var(--company-action)] bg-[var(--company-action)] text-[var(--company-on-action)]"
                    : "border-[var(--company-border)] bg-[var(--company-surface)] text-[var(--company-muted)] hover:text-[var(--company-ink)]"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-2 border-b border-[var(--company-border)] pb-3">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">
              Products and workflows
            </h3>
            <p className="mt-1 text-sm text-[var(--company-muted)]">
              Public discovery is open to explore. Most workspace tools need an account.
            </p>
          </div>
          <p role="status" aria-live="polite" className="text-sm font-medium text-[var(--company-muted)]">
            {matches.length} {matches.length === 1 ? "workflow" : "workflows"}
          </p>
        </div>

        {groupedMatches.length ? (
          <div className="mt-5 space-y-8">
            {groupedMatches.map(({ name, Icon, description, items }) => (
              <section key={name} aria-label={name}>
                <div className="mb-3 flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--company-tint)] text-[var(--company-ink)]" aria-hidden="true">
                    <Icon size={17} strokeWidth={1.7} />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold">{name}</h4>
                    <p className="mt-0.5 text-xs leading-5 text-[var(--company-muted)]">{description}</p>
                  </div>
                  <span className="ml-auto shrink-0 text-xs font-medium text-[var(--company-muted)]">
                    {items.length}
                  </span>
                </div>
                <div className="grid gap-x-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => {
                    const publicPath = PUBLIC_PATHS.get(String(item.slug));
                    return (
                      <article
                        key={`${item.slug}:${item.category}`}
                        className="flex min-h-[156px] flex-col border-t border-[var(--company-border)] px-1 py-4 transition-colors hover:bg-[var(--company-soft)]/70 sm:px-3 sm:py-5"
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[var(--company-muted)]">
                          {publicPath ? "Explore publicly" : "In your workspace"}
                        </p>
                        <h5 className="mt-2 text-[15px] font-bold leading-6 tracking-[-.02em]">
                          <Link
                            to={publicPath || "/register"}
                            className="rounded-sm text-[var(--company-ink)] underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#237eb5]"
                          >
                            {item.title}
                          </Link>
                        </h5>
                        <p className="mt-1.5 text-[13px] leading-[1.65] text-[var(--company-muted)]">{item.description}</p>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="mt-5 border-y border-dashed border-[var(--company-border)] bg-[var(--company-soft)] p-8 text-center">
            <h4 className="font-semibold">No matching workflows</h4>
            <p className="mt-2 text-sm text-[var(--company-muted)]">
              Try a different phrase or browse all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                updateCategory("All");
              }}
              className="mt-4 min-h-10 rounded-lg bg-[var(--company-action)] px-4 text-sm font-semibold text-[var(--company-on-action)]"
            >
              Show all workflows
            </button>
          </div>
        )}

      </div>
    </section>
  );
}
