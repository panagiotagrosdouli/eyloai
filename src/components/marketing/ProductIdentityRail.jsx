import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useAppCopy } from "@/hooks/useAppCopy";
import BrandLogo, { EyraOrb } from "@/components/brand/BrandLogo";
import { useAuth } from "@/lib/AuthContext";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";

/**
 * A small product map used at the public and first-use boundaries. It makes
 * the relationship between the workspace and its copilot explicit without
 * pretending that EYRA is a separate account or a static marketing mock.
 */
export default function ProductIdentityRail({ compact = false }) {
  const { copy } = useAppCopy();
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  const workspaceHref = publicWorkspaceHref("/home", signedIn);
  const eyraHref = publicWorkspaceHref("/home?eyra=open", signedIn);

  return (
    <section
      aria-labelledby="product-identity-heading"
      className={`product-identity-rail ${compact ? "product-identity-rail-compact" : ""}`}
    >
      <div className="product-identity-inner">
        <div className="product-identity-intro">
          <p className="product-identity-kicker">{copy("The EYLO system")}</p>
          <h2 id="product-identity-heading">{copy("One place to move from evidence to action.")}</h2>
          <p>{copy("EYLO keeps the work together. EYRA helps you think through the next step when you need it.")}</p>
        </div>

        <div className="product-identity-products">
          <Link to={workspaceHref} className="product-identity-card product-identity-eylo">
            <span className="product-identity-card-topline">
              <span className="product-identity-logo"><BrandLogo brand="eylo" size="compact" decorative /></span>
              <span className="product-identity-card-label">{copy("Research workspace")}</span>
            </span>
            <strong>{copy("Discover, organize and build.")}</strong>
            <span>{copy("Sources, projects, learning and collaboration stay connected.")}</span>
            <span className="product-identity-card-action">{copy("Open EYLO")} <ArrowRight size={15} aria-hidden="true" /></span>
          </Link>

          <Link to={eyraHref} className="product-identity-card product-identity-eyra">
            <span className="product-identity-card-topline">
              <span className="product-identity-orb"><EyraOrb className="h-9 w-9" /></span>
              <span className="product-identity-card-label"><Sparkles size={13} aria-hidden="true" /> {copy("Research copilot")}</span>
            </span>
            <strong>{copy("Ask better questions.")}</strong>
            <span>{copy("Use retrieved evidence and your workspace context to plan the next move.")}</span>
            <span className="product-identity-card-action">{copy("Open EYRA")} <ArrowRight size={15} aria-hidden="true" /></span>
          </Link>
        </div>

        {!compact && (
          <div className="product-identity-proof" aria-label="EYLO and EYRA principles">
            {[
              "Evidence stays visible",
              "You keep the final judgment",
              "Every action leads somewhere useful",
            ].map(label => (
              <span key={label}><Check size={14} aria-hidden="true" />{label}</span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
