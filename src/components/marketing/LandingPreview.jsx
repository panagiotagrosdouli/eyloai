import { useRef, useState } from "react";
import { ArrowUpRight, FolderOpen, Search, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const tabs = [
  {
    id: "discover",
    label: "Discover",
    icon: Search,
    title: "Follow the evidence to its source.",
    description: "Explore a public research result and see how EYLO presents source coverage and provenance.",
    image: "product-previews/research-discovery-example.png",
    alt: "EYLO research discovery screen with a clearly labelled fixture result and source coverage notes.",
    action: "Explore research",
    to: "/discover",
    imageClass: "eylo-preview-discovery-image",
  },
  {
    id: "workspace",
    label: "Workspace",
    icon: FolderOpen,
    title: "Keep the thread.",
    description: "A workspace brings projects, notes, tasks and saved research into one considered view.",
    image: "product-previews/eylo-workspace-example.png",
    alt: "Illustrative EYLO Home workspace showing task, calendar, project and note sections with synthetic example records.",
    action: "Create a workspace",
    to: "/register",
    imageClass: "eylo-preview-product-image",
  },
  {
    id: "eyra",
    label: "EYRA",
    icon: Sparkles,
    title: "Think it through.",
    description: "Use EYRA to work through a question, then review the sources and decide what to do next.",
    image: "product-previews/eyra-research-start-example.png",
    alt: "Illustrative EYRA research start screen showing research and strategy prompts with source-check guidance.",
    action: "Create an account to continue",
    to: "/register",
    imageClass: "eylo-preview-product-image",
  },
];

export default function LandingPreview() {
  const [active, setActive] = useState("workspace");
  const buttons = useRef([]);
  function navigateTabs(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setActive(tabs[next].id);
    buttons.current[next]?.focus();
  }

  return (
    <figure aria-label="EYLO product walkthrough" className="relative min-w-0 py-5 lg:py-12">
      <div className="eylo-preview-light eylo-preview-light--top" aria-hidden="true" />
      <div className="eylo-preview-light eylo-preview-light--bottom" aria-hidden="true" />
      <div className="eylo-preview-frame relative overflow-hidden rounded-[22px] border border-[var(--company-border)] bg-[var(--company-surface)] shadow-[0_24px_75px_-25px_rgba(23,42,64,.25)]">
        <div className="flex h-11 items-center justify-between border-b border-[var(--company-border)] bg-[var(--company-soft)] px-4 sm:px-5">
          <span className="text-[11px] font-semibold tracking-[.02em] text-[var(--company-muted)]">A closer look at EYLO</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--company-border)] bg-[var(--company-surface)] px-2.5 py-1 text-[10px] font-medium text-[var(--company-muted)]">
            Illustrative screens · sample data
          </span>
        </div>
        <div className="p-4 sm:p-6">
          <div role="tablist" aria-label="Explore EYLO product previews" className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--company-soft)] p-1">
            {tabs.map(({ id, label, icon: Icon }, index) => (
              <button
                key={id}
                ref={(element) => { buttons.current[index] = element; }}
                id={`preview-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={active === id}
                aria-controls={`preview-panel-${id}`}
                tabIndex={active === id ? 0 : -1}
                onClick={() => setActive(id)}
                onKeyDown={(event) => navigateTabs(event, index)}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 text-[11px] font-semibold transition sm:text-xs ${active === id ? "bg-[var(--company-surface)] text-[var(--company-ink)] shadow-sm" : "text-[var(--company-muted)] hover:text-[var(--company-ink)]"}`}
              >
                <Icon size={14} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          {tabs.map((tab) => (
            <div
              key={tab.id}
              id={`preview-panel-${tab.id}`}
              role="tabpanel"
              aria-labelledby={`preview-tab-${tab.id}`}
              hidden={active !== tab.id}
              tabIndex={0}
              className="outline-offset-4"
            >
              {active === tab.id && (
                <>
                  <div className={`eylo-preview-image-wrap ${tab.imageClass}`}>
                    <img
                      src={import.meta.env.BASE_URL + tab.image}
                      alt={tab.alt}
                      width={tab.id === "discover" ? "390" : "1440"}
                      height={tab.id === "discover" ? "1649" : "1000"}
                      loading={tab.id === "workspace" ? "eager" : "lazy"}
                      decoding="async"
                    />
                  </div>
                  <div className="mt-5 flex flex-col gap-4 border-t border-[var(--company-border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="max-w-[31rem]">
                      <h2 className="text-lg font-semibold tracking-[-.03em] sm:text-xl">{tab.title}</h2>
                      <p className="mt-1.5 text-xs leading-5 text-[var(--company-muted)] sm:text-sm sm:leading-6">{tab.description}</p>
                    </div>
                    <Link to={tab.to} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--company-action)] px-4 text-xs font-semibold text-[var(--company-on-action)] transition-colors hover:bg-[var(--company-action-hover)] sm:text-sm">
                      {tab.action}<ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="sr-only">Product screenshots use illustrative records. Public research results link to their available sources; workspace screenshots contain synthetic example data.</figcaption>
    </figure>
  );
}
