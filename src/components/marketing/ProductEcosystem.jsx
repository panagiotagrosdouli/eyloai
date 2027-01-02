import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, FileText, BookOpen, BriefcaseBusiness, FolderKanban, GraduationCap, Landmark, Lightbulb, ListChecks, Search, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";

const entries = [
  { title: "Research", description: "Find papers and explore evidence.", path: "/discover", Icon: Search, public: true },
  { title: "Researchers", description: "Find experts and collaborators.", path: "/academics", Icon: UsersRound, public: true },
  { title: "Opportunities", description: "Explore research careers and PhD positions.", path: "/careers", Icon: BriefcaseBusiness, public: true },
  { title: "Workspace", description: "Manage projects, documents and tasks.", path: "/projects", Icon: FolderKanban },
  { title: "Library", description: "Organize saved papers and follow their citations.", path: "/library", Icon: BookOpen },
  { title: "Research gaps", description: "Compare your papers and find what is still open.", path: "/research-gaps", Icon: Lightbulb },
  { title: "Literature review", description: "Plan, screen and document a review.", path: "/literature-review", Icon: ListChecks },
  { title: "Writing", description: "Write your paper with references and export to Word.", path: "/documents/new?template=paper", Icon: FileText },
  { title: "Data & Statistics", description: "Enter data, analyze results and explore statistical methods.", path: "/labs/data", Icon: BarChart3 },
  { title: "Career", description: "Build and review your CV with EYRA.", path: "/cv-builder", Icon: BriefcaseBusiness },
  { title: "Learning", description: "Plan study sessions and practice.", path: "/learn", Icon: GraduationCap },
  { title: "Funding", description: "Search open calls and prepare an application.", path: "/opportunities", Icon: Landmark },
];

export default function ProductEcosystem({ copy = text => text }) {
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  const workspaceHref = path => publicWorkspaceHref(path, signedIn);
  return (
    <section id="ecosystem" aria-labelledby="ecosystem-heading" className="scroll-mt-24 px-5 py-9 sm:px-9 sm:py-12 lg:px-16">
      <div className="mx-auto max-w-[1350px]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="ecosystem-heading" className="text-[clamp(1.7rem,3vw,2.6rem)] font-bold leading-tight tracking-[-.045em]">{copy("Explore the workspace")}</h2>
          <Link to={signedIn ? "/tools" : "/start"} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"> {copy(signedIn ? "All tools" : "Find your workflow")} <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-[var(--company-border)] bg-[var(--company-border)] sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(({ title, description, path, Icon, public: isPublic }) => (
            <Link key={path} to={isPublic ? path : workspaceHref(path)} className="group flex min-h-24 items-center gap-4 bg-[var(--company-surface)] p-5 transition-colors hover:bg-[var(--company-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--company-tint)]" aria-hidden="true"><Icon size={21} strokeWidth={1.7} /></span>
              <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{copy(title)}</span><span className="mt-1 block text-sm leading-5 text-[var(--company-muted)]">{copy(description)}</span></span>
              <ArrowRight size={17} className="shrink-0 text-[var(--company-muted)]" aria-hidden="true" />
            </Link>
          ))}
        </div>
        {!signedIn && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--company-muted)]"><p>{copy("For learning, teaching and research across disciplines. Explore public research freely; sign in for private workspace tools.")}</p><Link to="/register" className="company-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold">{copy("Create a workspace")} <ArrowRight size={15} aria-hidden="true" /></Link></div>}
      </div>
    </section>
  );
}
