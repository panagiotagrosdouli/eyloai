import { Link } from "react-router-dom";
import { Check, ArrowRight, Sparkles } from "lucide-react";
import { FREE_ACCESS_FEATURES, FREE_ACCESS_MODE, PLAN_CATALOG } from "@/lib/plan-catalog";
import PublicHeader from "./PublicHeader";

export default function PublicPlans({ standalone = false }) {
  const Heading = standalone ? "h1" : "h2";
  const section = (
    <section
      id="premium"
      aria-labelledby="premium-title"
      className="scroll-mt-24 px-5 py-20 sm:px-9 sm:py-24 lg:px-16"
    >
      <div className="mx-auto max-w-[1350px]">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--company-muted)]">
            Free access
          </p>
          <Heading
            id="premium-title"
            className="mt-4 text-[clamp(2.2rem,4vw,3.8rem)] font-bold leading-[1.12] tracking-[-.055em]"
          >
            Use the whole EYLO workspace.
            <br />
            Pay nothing to get started.
          </Heading>
          <p className="mt-5 text-base leading-7 text-[var(--company-muted)]">
            EYLO and its active products are available at no cost during the
            early-access period. Create an account and use the research,
            learning, productivity and collaboration workspace without a
            subscription.
          </p>
        </div>
        <p
          role="note"
          className="mt-8 rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-4 text-sm leading-6 text-[var(--company-muted)]"
        >
          {FREE_ACCESS_MODE
            ? "Free early access is active. No payment, card or checkout is required."
            : "Paid subscriptions are not available on this deployment."}
        </p>
        {FREE_ACCESS_MODE ? (
          <div className="mt-8 grid gap-4 lg:grid-cols-[1.05fr_.95fr]">
            <article className="flex min-w-0 flex-col rounded-2xl border border-[#24AAF3] bg-[var(--company-surface)] p-6 ring-1 ring-[#24AAF3]/30 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-2xl font-semibold">EYLO Free</h3>
                <span className="rounded-full bg-[var(--company-tint)] px-3 py-1 text-xs font-semibold">€0 forever</span>
              </div>
              <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--company-muted)]">Everything currently deployed is open during early access. Usage limits apply only where an external public provider requires them.</p>
              <Link to="/register" className="company-primary mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-center text-sm font-semibold">
                Create a free workspace <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </article>
            <article className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-6 sm:p-8">
              <h3 className="text-lg font-semibold">Included products</h3>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {FREE_ACCESS_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm leading-6 text-[var(--company-muted)]">
                    <Check size={16} className="mt-1 shrink-0" aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          </div>
        ) : (
        <div className="mt-8 grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLAN_CATALOG.map((plan) => (
            <article
              key={plan.key}
              className={`flex min-w-0 flex-col rounded-2xl border bg-[var(--company-surface)] p-5 sm:p-6 ${plan.featured ? "border-[#24AAF3] ring-1 ring-[#24AAF3]" : "border-[var(--company-border)]"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-semibold">{plan.name}</h3>
                {plan.featured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--company-tint)] px-2.5 py-1 text-[10px] font-semibold text-[var(--company-ink)]">
                    <Sparkles size={12} aria-hidden="true" />
                    Premium
                  </span>
                )}
              </div>
              <p className="mt-5 break-words text-4xl font-bold tracking-tight tabular-nums">
                {plan.price}
              </p>
              <p className="mt-2 text-xs text-[var(--company-muted)]">
                {plan.period}
                {plan.key !== "free" ? " · planned" : ""}
              </p>
              <ul className="my-7 flex-1 space-y-3">
                {plan.features.slice(0, 4).map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-sm leading-6 text-[var(--company-muted)]"
                  >
                    <Check
                      size={16}
                      className="mt-1 shrink-0"
                      aria-hidden="true"
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                to={plan.key === "free" ? "/register" : "/contact"}
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-center text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${plan.key === "free" ? "company-primary" : "border border-[var(--company-border)] hover:bg-[var(--company-soft)]"}`}
              >
                {plan.key === "free"
                  ? "Start with Free"
                  : `Ask about ${plan.name}`}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
        )}
        <p className="mt-6 max-w-3xl text-xs leading-6 text-[var(--company-muted)]">
          EYLO may introduce optional plans in the future, but no paid plan is
          active or required for the current workspace. External research and
          AI providers can impose rate limits; original sources and human
          scientific judgement remain essential.
        </p>
      </div>
    </section>
  );
  return standalone ? (
    <div className="eylo-company min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <PublicHeader />
      <main>{section}</main>
      <footer className="border-t border-[var(--company-border)] px-5 py-8 text-center text-sm">
        <Link to="/">Back to EYLO</Link>
      </footer>
    </div>
  ) : (
    section
  );
}
