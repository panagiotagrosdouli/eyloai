import "./what-eylo-does.css";

const SHOTS = [
  {
    file: "compare-studies.webp", width: 1455, height: 1265,
    title: "Compare the studies you find",
    alt: "A table of four example studies with their design, sample size and quoted finding",
  },
  {
    file: "project.webp", width: 1214, height: 430,
    title: "Keep everything in one project",
    alt: "An example project with its notes, tasks and goal",
  },
  {
    file: "write-paper.webp", width: 1527, height: 616,
    title: "Write the paper, references included",
    alt: "Saved example papers beside a finished APA reference list, with a button to export to Word",
  },
];

/** Real EYLO screens, filled with example data, along the line from a question to a paper. */
export default function WhatEyloDoes({ copy }) {
  return (
    <section id="what-eylo-does" aria-labelledby="what-eylo-does-heading" className="eylo-does scroll-mt-20">
      <h2 id="what-eylo-does-heading" className="sr-only">{copy("What EYLO does")}</h2>
      <ol>
        {SHOTS.map(({ file, width, height, title, alt }) => (
          <li key={file}>
            <h3>{copy(title)}</h3>
            <img src={`${import.meta.env.BASE_URL}product/${file}`} alt={copy(alt)} width={width} height={height} loading="lazy" decoding="async" />
          </li>
        ))}
      </ol>
      <p className="eylo-does-note">{copy("Screens from EYLO with example data.")}</p>
    </section>
  );
}
