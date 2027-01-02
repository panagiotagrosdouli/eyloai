import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppCopy } from '@/hooks/useAppCopy';

// Same picture as the public page, now drawn from the owner's own rows:
// recent work flows through EYRA into the current project.
const SOURCES = ['OpenAlex', 'arXiv', 'Europe PMC', 'Crossref', 'Semantic Scholar'];
const ROW = 56;

export default function ResearchConvergence({ items, project }) {
  const [active, setActive] = useState(-1);
  const { copy } = useAppCopy();
  const own = items.length > 0;
  const rows = own ? items.slice(0, 5) : SOURCES.map(title => ({ key: title, title }));
  const height = rows.length * ROW;
  const middle = height / 2;
  const gap = /** @type {React.CSSProperties} */ ({ '--flow-gap': `${Math.max(0, (height - 112) / 2)}px` });
  const curve = index => `M0 ${index * ROW + ROW / 2} C 50 ${index * ROW + ROW / 2}, 50 ${middle}, 100 ${middle}`;

  return (
    <figure className="flow" style={gap} aria-label={copy(own ? 'Your recent work, connected to your project' : 'Where your search looks')}>
      <div className="flow-top">
        <ul>
          {rows.map((row, index) => (
            <li key={row.key} style={{ height: ROW }} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(-1)} onFocus={() => setActive(index)} onBlur={() => setActive(-1)}>
              {row.to ? <Link to={row.to}><span>{row.title}</span><small>{copy(row.type)}</small></Link> : <p>{row.title}</p>}
            </li>
          ))}
        </ul>
        <svg viewBox={`0 0 100 ${height}`} style={{ height }} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="flow-thread" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
              <stop offset="0" stopColor="#24aaf3" /><stop offset="1" stopColor="#8b6cff" />
            </linearGradient>
          </defs>
          {rows.map((row, index) => (
            <g key={row.key} data-active={active === index ? 'true' : undefined}>
              <path className="flow-line" d={curve(index)} />
              <path className="flow-light" pathLength="1" style={{ animationDelay: `${index * -1.3}s` }} d={curve(index)} />
            </g>
          ))}
        </svg>
        <span className="flow-orb" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`} alt="" width="112" height="112" /></span>
      </div>
      <Link className="flow-project" to={project.to}>
        <small>{copy(project.kind)}</small>
        <span>{copy(project.title)}</span>
      </Link>
    </figure>
  );
}
