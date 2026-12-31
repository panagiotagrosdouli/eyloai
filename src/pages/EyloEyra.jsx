import SeeEylo from '@/components/eylo/SeeEylo';
import SeeEyra from '@/components/eylo/SeeEyra';
import ResearchQuestion from '@/components/eylo/ResearchQuestion';
import { useNavigate } from 'react-router-dom';

export default function EyloEyra() {
  const navigate = useNavigate();

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050810] px-6 py-12 text-white sm:py-16">
      <div className="pointer-events-none absolute -left-32 top-12 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-80 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-6xl">
        <p className="inline-flex items-center rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-200">EYLO + EYRA</p>
        <h1 className="mt-5 max-w-4xl text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">From questions to <span className="text-cyan-200">research pathways.</span></h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-slate-400 sm:text-lg">
          EYLO discovers evidence. EYRA helps understand where research can go next.
        </p>
        <section aria-labelledby="research-question-heading" className="mt-10 max-w-3xl">
          <p id="research-question-heading" className="mb-3 text-sm font-medium text-slate-300">Start with the question behind your research.</p>
          <ResearchQuestion onSubmit={(draft) => navigate(`/search?q=${encodeURIComponent(draft)}`)} />
        </section>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <SeeEylo />
          <SeeEyra />
        </div>
      </div>
    </main>
  );
}
