export default function SeeEyra() {
  return (
    <section className="rounded-3xl border border-violet-300/20 bg-gradient-to-br from-violet-300/10 to-white/[0.03] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-200">Reasoning layer</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">See EYRA</h2>
      <p className="mt-3 text-slate-300">Understand evidence, connections and possible next research actions.</p>
      <ul className="mt-6 grid grid-cols-2 gap-2 text-sm text-slate-300">
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Evidence</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Research gaps</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Connections</li>
        <li className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">Next actions</li>
      </ul>
    </section>
  );
}
