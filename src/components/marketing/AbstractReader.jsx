import { useMemo, useState } from 'react';
import SourceTrace from '@/components/discovery/SourceTrace';
import { evidenceSnapshot } from '@/lib/evidence-snapshot.mjs';

// Invented for this page and labelled as such. It runs through the same rules as real results.
const EXAMPLE = 'Sleep changes with age, and its link with memory is still debated. We conducted a randomized controlled trial of a four-week sleep programme in older adults. A total of 128 adults were randomly assigned to the programme or to usual care. Word recall was tested at the start and after four weeks. Recall was significantly higher in the programme group than in usual care. The trial did not measure effects beyond four weeks.';
const MAX_LENGTH = 6000;

/** The product's own reading rules, running in the visitor's browser. */
export default function AbstractReader({ copy }) {
  const [draft, setDraft] = useState('');
  const [own, setOwn] = useState('');
  const summary = own || EXAMPLE;
  const snapshot = useMemo(() => evidenceSnapshot({ title: '', summary }), [summary]);
  const labels = Object.fromEntries(['Design', 'Sample', 'Finding', 'Sentence', 'Not stated in the abstract', 'Read from the abstract'].map(text => [text, copy(text)]));
  return (
    <section id="reader" aria-labelledby="reader-title" className="reader scroll-mt-24 px-5 sm:px-9 lg:px-16">
      <div className="mx-auto max-w-[1350px]">
        <h2 id="reader-title">{copy("Every line points to its source.")}</h2>
        <p className="reader-lead">{copy("EYLO reads the design, sample and finding from each abstract and shows the sentence each one came from. No AI, no guessing: what is not written stays empty.")}</p>
        <div className="reader-sheet">
          <p className="reader-label" role="status">{own ? copy("Your abstract") : copy("An example abstract, invented for this page. Choose a field to see its sentence.")}</p>
          <div lang="en"><SourceTrace key={summary} summary={summary} snapshot={snapshot} labels={labels} /></div>
        </div>
        <form className="reader-try" onSubmit={event => { event.preventDefault(); setOwn(draft.trim()); }}>
          <label htmlFor="reader-input">{copy("Try it with an abstract you know")}</label>
          <textarea id="reader-input" rows={3} maxLength={MAX_LENGTH} value={draft} onChange={event => setDraft(event.target.value)} placeholder={copy("Paste an abstract in English")} aria-describedby="reader-privacy" />
          <div>
            <button type="submit" disabled={!draft.trim()} className="company-primary">{copy("Read this abstract")}</button>
            {own && <button type="button" className="reader-reset" onClick={() => { setOwn(''); setDraft(''); }}>{copy("Show the example again")}</button>}
            <p id="reader-privacy">{copy("It is read in your browser and not sent anywhere.")}</p>
          </div>
        </form>
      </div>
    </section>
  );
}
