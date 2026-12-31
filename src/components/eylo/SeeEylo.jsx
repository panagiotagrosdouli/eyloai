import { Link } from 'react-router-dom';

export default function SeeEylo() {
  return (
    <section className="rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-cyan-300/10 to-white/[0.03] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">Evidence layer</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">See EYLO</h2>
      <p className="mt-3 text-slate-300">Discover research evidence, papers, researchers and institutions.</p>
      <ul className="mt-6 grid grid-cols-2 gap-2 text-sm text-slate-300">
        {[
          ['/search', 'Papers'],
          ['/academics', 'Researchers'],
          ['/academics?view=institutions', 'Institutions'],
          ['/careers', 'Opportunities'],
        ].map(([to, label]) => (
          <li key={to}>
            <Link to={to} className="block rounded-xl border border-white/10 bg-black/10 px-3 py-2 transition hover:border-cyan-200/50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
