import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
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
  toolHref,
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
  ["funding", "/careers"],
]);

export default function ProductEcosystem({ mode = "overview" }) {
  const { status } = useAuth();
  const signedIn = status === "authenticated";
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

  function updateCategory(name) { setCategory(name); }

  if (mode === "overview") {
    return (
      <section
        id="ecosystem"
        aria-labelledby="ecosystem-heading"
        className="scroll-mt-24 px-5 py-9 sm:px-9 sm:py-12 lg:px-16"
      >
        <div className="mx-auto max-w-[1350px]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="ecosystem-heading" className="text-[clamp(1.7rem,3vw,2.6rem)] font-bold leading-tight tracking-[-.045em]">Explore the EYLO ecosystem.</h2>
            <Link to={signedIn ? "/tools" : "/products"} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">{signedIn ? "All tools" : "Find your workflow"} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredItems.map((item) => {
              const publicPath = PUBLIC_PATHS.get(String(item.slug));
              const destination = publicPath || (signedIn ? toolHref(item) : "/register?from=" + encodeURIComponent(toolHref(item)));
              const Icon = CATEGORY_ICONS[item.category] || Shapes;
              return (
                <Link key={item.slug} to={destination} className="group flex min-h-24 items-center gap-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-4 transition-colors hover:bg-[var(--company-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#237eb5]">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--company-tint)]" aria-hidden="true"><Icon size={21} strokeWidth={1.7} /></span>
                  <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{item.title}</span><span className="mt-1 block text-xs leading-5 text-[var(--company-muted)]">{item.description}</span></span>
                  <ArrowRight size={17} className="shrink-0 text-[var(--company-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
          {!signedIn && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--company-muted)]"><p>Public search is open. Your workspace needs an account.</p><Link to="/register" className="company-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold">Create a workspace <ArrowRight size={15} aria-hidden="true" /></Link></div>}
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
                            to={publicPath || (signedIn ? toolHref(item) : "/register")}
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
