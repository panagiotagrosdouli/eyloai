import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function ResearchQuestion() {
  const [question, setQuestion] = useState('');
  const navigate = useNavigate();

  const explore = event => {
    event.preventDefault();
    const query = question.trim();
    if (!query) return;
    // Keep the public entry useful without requiring an AI session. The real
    // discovery route retrieves source-linked records and preserves the exact
    // question in the URL for a shareable, reviewable research handoff.
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <form onSubmit={explore} className="rounded-3xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl shadow-cyan-950/20 sm:p-5">
      <label htmlFor="eylo-research-question" className="sr-only">Research question</label>
      <input
        id="eylo-research-question"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Ask a research question..."
        className="min-h-14 w-full rounded-2xl border border-white/10 bg-black/10 px-4 text-base text-white outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-cyan-300/60"
      />
      <button type="submit" disabled={!question.trim()} className="mt-3 min-h-11 rounded-xl bg-cyan-300 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 disabled:cursor-not-allowed disabled:opacity-45">
        Explore
      </button>
    </form>
  );
}
