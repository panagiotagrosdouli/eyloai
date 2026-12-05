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
  DIRECTORY,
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
const FIRST_VIEW_COUNT = 12;

export default function ProductEcosystem() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [showAll, setShowAll] = useState(false);
  const matches = useMemo(
    () =>
      DIRECTORY.filter(
        (item) =>
          (category === "All" || item.category === category) &&
          matchesIntent(item, query),
      ),
    [category, query],
  );
  const visibleItems = showAll || query.trim() ? matches : matches.slice(0, FIRST_VIEW_COUNT);
  const groupedMatches = useMemo(
    () =>
      CATEGORIES.slice(1)
        .map((name) => ({
          name,
          Icon: CATEGORY_ICONS[name] || Shapes,
          description: CATEGORY_COPY[name],
          items: visibleItems.filter((item) => item.category === name),
        }))
        .filter((group) => group.items.length),
    [visibleItems],
  );

  function updateCategory(name) {
    setCategory(name);
    setShowAll(name !== "All");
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

        <div className="mt-8 rounded-2xl border border-[var(--company-border)] bg-[var(--company-soft)] p-4 sm:p-5">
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
              className="min-h-12 w-full rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] pl-11 pr-4 text-sm text-[var(--company-ink)] placeholder:text-[var(--company-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#237eb5]"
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
                className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition ${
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
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => {
                    const publicPath = PUBLIC_PATHS.get(String(item.slug));
                    return (
                      <article
                        key={`${item.slug}:${item.category}`}
                        className="flex min-h-[188px] flex-col rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 shadow-[0_8px_24px_-22px_rgba(23,42,64,.55)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-24px_rgba(23,42,64,.42)] motion-reduce:transform-none"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--company-soft)] text-[var(--company-ink)]" aria-hidden="true">
                            <Icon size={18} strokeWidth={1.7} />
                          </span>
                          <span className="rounded-full border border-[var(--company-border)] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[.1em] text-[var(--company-muted)]">
                            {publicPath ? "Public to explore" : "Workspace app"}
                          </span>
                        </div>
                        <h5 className="mt-4 text-[15px] font-bold leading-6 tracking-[-.02em]">{item.title}</h5>
                        <p className="mt-1.5 flex-1 text-[13px] leading-[1.65] text-[var(--company-muted)]">{item.description}</p>
                        <Link
                          to={publicPath || "/register"}
                          aria-label={
                            publicPath
                              ? `Explore ${item.title}`
                              : `Create a workspace to use ${item.title}`
                          }
                          className="mt-3 inline-flex min-h-10 items-center gap-1.5 self-start text-[13px] font-semibold text-[var(--company-ink)] underline decoration-[var(--company-border)] underline-offset-4 hover:decoration-current"
                        >
                          {publicPath ? "Explore" : "Create a workspace"}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--company-border)] bg-[var(--company-soft)] p-8 text-center">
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

        {!showAll && !query.trim() && category === "All" && matches.length > FIRST_VIEW_COUNT && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] px-4 text-sm font-semibold transition hover:bg-[var(--company-soft)]"
          >
            Show all {matches.length} workflows <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
