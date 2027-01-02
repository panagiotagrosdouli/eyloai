import "./evidence-convergence.css";

// The five public indexes discovery queries. Their records meet in EYRA and
// leave as one line, which continues down the page to the finished paper.
const SOURCES = ["OpenAlex", "arXiv", "Europe PMC", "Crossref", "Semantic Scholar"];
const SPREAD = [-34, -20, -7, 6, 19, 33];

export default function EvidenceConvergence({ label }) {
  return (
    <>
    <figure className="convergence" role="img" aria-label={label}>
      <svg viewBox="0 0 760 720" aria-hidden="true">
        <defs>
          <linearGradient id="thread" gradientUnits="userSpaceOnUse" x1="590" y1="0" x2="380" y2="0">
            <stop offset="0" stopColor="#24AAF3" stopOpacity=".15" /><stop offset=".5" stopColor="#24AAF3" /><stop offset="1" stopColor="#8B6CFF" />
          </linearGradient>
        </defs>
        {SOURCES.map((name, source) => {
          const y = 70 + source * 145;
          return (
            <g key={name}>
              {SPREAD.map((offset, index) => {
                const d = `M590 ${y + offset * 0.55} C 480 ${y + offset}, 500 ${340 + offset * 1.5}, 360 ${340 + offset * 1.3}`;
                return <path key={offset} d={d} className={index === source ? "convergence-light" : ""} pathLength="1" style={index === source ? { animationDelay: `${source * 0.9}s` } : undefined} />;
              })}
              <text x="602" y={y + 5}>{name}</text>
            </g>
          );
        })}
      </svg>
      <span className="convergence-mark"><img src={`${import.meta.env.BASE_URL}brand/eyra-identity-light.webp`} alt="" width="480" height="162" decoding="async" /></span>
    </figure>
    <svg className="convergence-out" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M100 0 C 100 75, 0 25, 0 100" /></svg>
    </>
  );
}
