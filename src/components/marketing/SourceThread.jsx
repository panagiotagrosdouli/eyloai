import "./source-thread.css";

// The five public indexes discovery queries, converging into one line of work.
const SOURCES = ["OpenAlex", "arXiv", "Europe PMC", "Crossref", "Semantic Scholar"];

export default function SourceThread({ label, project, caption }) {
  return (
    <figure className="source-thread">
      <svg viewBox="0 0 560 420" role="img" aria-label={label}>
        <defs>
          <linearGradient id="source-thread-line" gradientUnits="userSpaceOnUse" x1="170" y1="0" x2="420" y2="0">
            <stop offset="0" stopColor="#24AAF3" />
            <stop offset="1" stopColor="#8B6CFF" />
          </linearGradient>
        </defs>
        {SOURCES.map((name, index) => {
          const y = 40 + index * 62;
          return (
            <g key={name}>
              <text x="0" y={y + 6}>{name}</text>
              <path pathLength="1" style={{ animationDelay: `${index * 110}ms` }}
                d={`M178 ${y} C 300 ${y}, 300 164, 408 164`} />
              <path className="source-thread-light" pathLength="1" style={{ animationDelay: `${1.4 + index * 0.7}s` }}
                d={`M178 ${y} C 300 ${y}, 300 164, 408 164`} />
            </g>
          );
        })}
        <path pathLength="1" style={{ animationDelay: "700ms" }} d="M456 212 C 456 290, 420 350, 300 368" />
        <path className="source-thread-light" pathLength="1" style={{ animationDelay: "3s" }} d="M456 212 C 456 290, 420 350, 300 368" />
        <circle cx="456" cy="164" r="62" className="source-thread-halo" />
        <image href={`${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`} x="408" y="116" width="96" height="96" />
        <rect x="70" y="340" width="230" height="56" rx="10" />
        <text x="185" y="374" textAnchor="middle" className="source-thread-project">{project}</text>
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
