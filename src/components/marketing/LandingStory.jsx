import { Link } from "react-router-dom";
import { CAMPUSES, COMPLAINTS, RESEARCH_PATH, commonsImage, commonsPage } from "@/lib/landing-example.mjs";
import { publicWorkspaceHref } from "@/lib/public-workspace-journey.mjs";
import "./landing-story.css";

/** The places behind the papers. */
export function CampusStrip({ copy }) {
  return (
    <section className="campus-strip" aria-labelledby="campus-heading">
      <div className="campus-row">
        {CAMPUSES.map(campus => (
          <figure key={campus.name}>
            <img src={commonsImage(campus.photo)} alt={campus.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.hidden = true; }} />
            <figcaption>{campus.name}<a href={commonsPage(campus.photo)} target="_blank" rel="noopener noreferrer" aria-label={`${campus.name}: ${copy("photo and licence on Wikimedia Commons")}`}>{copy("Photo: Commons")}</a></figcaption>
          </figure>
        ))}
      </div>
      <div className="campus-text">
        <h2 id="campus-heading">{copy("Research has an address. See who did it, and where.")}</h2>
        <div>
          <Link to="/academics">{copy("Discover researchers")}</Link>
          <Link to="/careers">{copy("Explore opportunities")}</Link>
        </div>
      </div>
    </section>
  );
}

/** One question, followed to the end. */
export function ResearchPath({ copy, signedIn }) {
  return (
    <section className="research-path" aria-labelledby="path-heading">
      <h2 id="path-heading">{copy("One question, followed to the end.")}</h2>
      <ol>
        {RESEARCH_PATH.map(({ step, text, to, open }) => (
          <li key={step}>
            <Link to={open ? to : publicWorkspaceHref(to, signedIn)}>{copy(step)}</Link>
            <p>{copy(text)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Complaints({ copy }) {
  return (
    <section id="why-eylo" className="complaints" aria-labelledby="complaints-heading">
      <h2 id="complaints-heading">{copy("Things researchers say out loud.")}</h2>
      <dl id="who-its-for">
        {COMPLAINTS.map(([said, answer]) => (
          <div key={said}><dt>{copy(said)}</dt><dd>{copy(answer)}</dd></div>
        ))}
      </dl>
    </section>
  );
}
