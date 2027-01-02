import { Link } from "react-router-dom";
import { BarChart3, FileText, BookOpen, BriefcaseBusiness, FolderKanban, GraduationCap, Landmark, Lightbulb, ListChecks, Search, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";

const entries = [
  { title: "Research", path: "/discover", Icon: Search, public: true },
  { title: "Researchers", path: "/academics", Icon: UsersRound, public: true },
  { title: "Opportunities", path: "/careers", Icon: BriefcaseBusiness, public: true },
  { title: "Workspace", path: "/projects", Icon: FolderKanban },
  { title: "Library", path: "/library", Icon: BookOpen },
  { title: "Research gaps", path: "/research-gaps", Icon: Lightbulb },
  { title: "Literature review", path: "/literature-review", Icon: ListChecks },
  { title: "Writing", path: "/documents/new?template=paper", Icon: FileText },
  { title: "Data & Statistics", path: "/labs/data", Icon: BarChart3 },
  { title: "Career", path: "/cv-builder", Icon: BriefcaseBusiness },
  { title: "Learning", path: "/learn", Icon: GraduationCap },
  { title: "Funding", path: "/opportunities", Icon: Landmark },
];

export default function ProductEcosystem({ copy = text => text }) {
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  const workspaceHref = path => publicWorkspaceHref(path, signedIn);
  return (
    <section id="ecosystem" aria-labelledby="ecosystem-heading" className="eylo-index scroll-mt-16">
      <h2 id="ecosystem-heading">{copy("Explore the workspace")}</h2>
      <ul>
        {entries.map(({ title, path, Icon, public: isPublic }) => (
          <li key={path}><Link to={isPublic ? path : workspaceHref(path)}><Icon size={22} strokeWidth={1.6} aria-hidden="true" />{copy(title)}</Link></li>
        ))}
      </ul>
    </section>
  );
}
