import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { EXAMPLE_QUESTION, EXAMPLE_STUDIES, commonsImage, commonsPage } from "@/lib/landing-example.mjs";
import "./landing-story.css";

/** Three real studies, the way EYLO sets them side by side. */
export default function EvidenceSheet({ copy }) {
  return (
    <figure className="evidence-sheet">
      <figcaption>
        <strong>{EXAMPLE_QUESTION}</strong>
        <span>{copy("A real search, 31 December 2026")}</span>
      </figcaption>
      <ol>
        {EXAMPLE_STUDIES.map(study => (
          <li key={study.doi}>
            <a className="sheet-photo" href={commonsPage(study.photo)} target="_blank" rel="noopener noreferrer" aria-label={`${study.place}: ${copy("photo and licence on Wikimedia Commons")}`}>
              <img src={commonsImage(study.photo, 250)} alt="" width="112" height="112" decoding="async" onError={event => { event.currentTarget.hidden = true; }} />
            </a>
            <div>
              <a className="sheet-title" href={`https://doi.org/${study.doi}`} target="_blank" rel="noopener noreferrer">{study.title}</a>
              <blockquote>“{study.finding}”</blockquote>
              <p>{study.people}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to={`/discover?q=${encodeURIComponent(EXAMPLE_QUESTION)}`}>{copy("Run this search yourself")} <ArrowRight size={18} aria-hidden="true" /></Link>
    </figure>
  );
}
