export default function SeeEylo() {
  return (
    <section className="rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-cyan-300/10 to-white/[0.03] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">Evidence layer</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">See EYLO</h2>
      <p className="mt-3 text-slate-300">Discover research evidence, papers, researchers and institutions.</p>
      <ul className="mt-6 grid grid-cols-2 gap-2 text-sm text-slate-300">
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Papers</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Researchers</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Institutions</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Opportunities</li>
      </ul>
    </section>
  );
}
