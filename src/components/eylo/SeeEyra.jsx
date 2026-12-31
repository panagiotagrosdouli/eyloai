import { Link } from 'react-router-dom';

export default function SeeEyra() {
  return (
    <section className="rounded-3xl border border-sky-300/20 bg-gradient-to-br from-sky-300/10 to-white/[0.03] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">Reasoning layer</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">See EYRA</h2>
      <p className="mt-3 text-slate-300">Understand evidence, connections and possible next research actions.</p>
      <ul className="mt-6 grid grid-cols-2 gap-2 text-sm text-slate-300">
        {[
          ['/home?eyra=open', 'Evidence'],
          ['/research-gaps', 'Research gaps'],
          ['/knowledge-graph', 'Connections'],
          ['/home?eyra=open', 'Next actions'],
        ].map(([to, label], index) => (
          <li key={`${to}-${index}`}>
            <Link to={to} className="block rounded-xl border border-white/10 bg-black/10 px-3 py-2 transition hover:border-sky-200/50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-200">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
