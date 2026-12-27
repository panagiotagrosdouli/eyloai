import { useState } from 'react';

/** @param {{ onSubmit?: (draft: string) => void }} [props] */
export default function ResearchQuestion({ onSubmit } = {}) {
  const [question, setQuestion] = useState('');
  const submitQuestion = () => {
    const draft = question.trim();
    if (!draft) return;
    if (typeof onSubmit === 'function') {
      onSubmit(draft);
      return;
    }
    window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft } }));
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl shadow-cyan-950/20 sm:p-5">
      <form onSubmit={(event) => { event.preventDefault(); submitQuestion(); }}>
        <label htmlFor="eylo-research-question" className="sr-only">Research question</label>
        <input
          id="eylo-research-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a research question..."
          className="min-h-14 w-full rounded-2xl border border-white/10 bg-black/10 px-4 text-base text-white outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-cyan-300/60"
        />
        <button type="submit" disabled={!question.trim()} className="mt-3 min-h-11 rounded-xl bg-cyan-300 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 disabled:cursor-not-allowed disabled:opacity-50">
          Explore
        </button>
      </form>
    </div>
  );
}
