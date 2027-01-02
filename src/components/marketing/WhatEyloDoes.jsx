import "./what-eylo-does.css";

const SHOTS = [
  {
    file: "compare-studies.webp", width: 1455, height: 1265,
    title: "Compare the studies you find",
    body: "Search scholarly indexes with one question. EYLO lays the results out in a table: design, sample size and the finding in the authors’ own words. Every row leads back to the original paper.",
    alt: "A table of four example studies with their design, sample size and quoted finding",
  },
  {
    file: "write-paper.webp", width: 1527, height: 616,
    title: "Write the paper, references included",
    body: "Cite the papers you saved while you write. EYLO builds the reference list in APA, MLA, Chicago, IEEE or Vancouver, warns you about retracted papers and exports everything to Word.",
    alt: "Saved example papers beside a finished APA reference list, with a button to export to Word",
  },
  {
    file: "project.webp", width: 1214, height: 430,
    title: "Keep everything in one project",
    body: "Papers, notes, tasks and deadlines stay together, so you can pick up where you stopped.",
    alt: "An example project with its notes, tasks and goal",
  },
  {
    file: "flashcards.webp", width: 1402, height: 482,
    title: "Study for the exam too",
    body: "Plan your courses and review flashcards. How well you remember each card sets when it comes back.",
    alt: "An example flashcard that asks: What is a confounder?",
  },
];

/** Real EYLO screens, filled with example data. */
export default function WhatEyloDoes({ copy }) {
  return (
    <section id="what-eylo-does" aria-labelledby="what-eylo-does-heading" className="eylo-does scroll-mt-20 px-5 sm:px-9 lg:px-16">
      <div className="eylo-does-inner">
        <header>
          <h2 id="what-eylo-does-heading">{copy("What EYLO does")}</h2>
          <p>{copy("EYLO is where your research lives: finding papers, comparing them, organizing the work and studying.")}</p>
        </header>
        {SHOTS.map(({ file, width, height, title, body, alt }) => (
          <article key={file}>
            <div>
              <h3>{copy(title)}</h3>
              <p>{copy(body)}</p>
            </div>
            <img src={`${import.meta.env.BASE_URL}product/${file}`} alt={copy(alt)} width={width} height={height} loading="lazy" decoding="async" />
          </article>
        ))}
        <p className="eylo-does-note">{copy("Screens from EYLO with example data.")}</p>
      </div>
    </section>
  );
}
