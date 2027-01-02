import { useEffect, useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { REFERENCE_FILE_BYTES, readReferenceFile, saveReferences } from '@/lib/reference-records.mjs';

const COPY = {
  en: { title: 'Import references', body: 'From Zotero, Mendeley, EndNote or Paperpile, as RIS, BibTeX or CSL JSON. You choose what to save.', choose: 'Choose a file', found: n => `${n.toLocaleString('en')} references found`, duplicates: n => `${n} repeated in the file`, skipped: n => `${n} without a title left out`,
    all: 'Select all', save: n => `Save ${n.toLocaleString('en')} to Library`, saving: (a, b) => `Saving ${a} of ${b}…`, stop: 'Stop', clear: 'Clear', done: r => `${r.saved} saved. ${r.existing} were already in your Library.`, failed: n => `${n} could not be saved. Choose Save again to retry only those.`, stopped: 'Stopped. Saving again continues where it left off.', noAuthor: 'Author not recorded', noYear: 'no year', error: 'The references could not be saved. Your Library was not checked, so nothing was written.' },
  el: { title: 'Εισαγωγή αναφορών', body: 'Από Zotero, Mendeley, EndNote ή Paperpile, σε RIS, BibTeX ή CSL JSON. Εσύ διαλέγεις τι θα αποθηκευτεί.', choose: 'Διάλεξε αρχείο', found: n => `Βρέθηκαν ${n.toLocaleString('el')} αναφορές`, duplicates: n => `${n} επαναλαμβάνονται στο αρχείο`, skipped: n => `${n} χωρίς τίτλο παραλείφθηκαν`,
    all: 'Επιλογή όλων', save: n => `Αποθήκευση ${n.toLocaleString('el')} στη Βιβλιοθήκη`, saving: (a, b) => `Αποθήκευση ${a} από ${b}…`, stop: 'Διακοπή', clear: 'Καθαρισμός', done: r => `Αποθηκεύτηκαν ${r.saved}. Υπήρχαν ήδη ${r.existing}.`, failed: n => `${n} δεν αποθηκεύτηκαν. Πάτησε ξανά Αποθήκευση για να δοκιμάσεις μόνο αυτές.`, stopped: 'Σταμάτησε. Με νέα αποθήκευση συνεχίζει από εκεί που έμεινε.', noAuthor: 'Χωρίς συγγραφέα', noYear: 'χωρίς έτος', error: 'Οι αναφορές δεν αποθηκεύτηκαν. Η Βιβλιοθήκη δεν μπόρεσε να ελεγχθεί, οπότε δεν γράφτηκε τίποτα.' },
};
const button = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50';

export default function ReferenceImport({ ownerId, onSaved }) {
  const { locale } = useInterfaceLocale();
  const copy = COPY[locale] || COPY.en;
  const [preview, setPreview] = useState(null);
  const [chosen, setChosen] = useState(new Set());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);
  const input = useRef(null);
  const task = useRef(null);
  useEffect(() => () => task.current?.abort(), []);

  const read = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(''); setMessage(''); setPreview(null);
    try {
      if (file.size > REFERENCE_FILE_BYTES) throw new Error('Choose a reference file of 5 MB or less.');
      const result = readReferenceFile(file.name, await file.text());
      setPreview(result); setChosen(new Set(result.records.map(item => item.id)));
    } catch (failure) { setError(failure.message); }
  };
  const save = async () => {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setError(''); setMessage(''); setProgress([0, chosen.size]);
    try {
      const result = await saveReferences({ entities: base44.entities, records: preview.records.filter(item => chosen.has(item.id)), ownerId, signal: controller.signal, onProgress: (a, b) => setProgress([a, b]) });
      setMessage([copy.done(result), result.failed.length && copy.failed(result.failed.length), result.stopped && copy.stopped].filter(Boolean).join(' '));
      if (!result.failed.length && !result.stopped) setPreview(null);
      if (result.saved) onSaved?.();
    } catch { setError(copy.error); }
    finally { task.current = null; setProgress(null); }
  };

  return <section lang={locale} aria-labelledby="reference-import-title" className="rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64"><h3 id="reference-import-title" className="font-semibold">{copy.title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.body}</p></div>
      <button type="button" disabled={Boolean(progress)} onClick={() => input.current?.click()} className={button}><FileUp size={16} aria-hidden="true" />{copy.choose}</button>
      <input ref={input} type="file" aria-label={copy.choose} tabIndex={-1} accept=".ris,.bib,.bibtex,.json,.csljson,.txt" onChange={read} className="sr-only" />
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    <p role="status" className={message || progress ? 'mt-3 text-sm' : 'sr-only'}>{progress ? copy.saving(...progress) : message}</p>
    {preview && <div className="mt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><strong>{copy.found(preview.records.length)}</strong>{preview.duplicates > 0 && <span className="text-muted-foreground">{copy.duplicates(preview.duplicates)}</span>}{preview.skipped > 0 && <span className="text-muted-foreground">{copy.skipped(preview.skipped)}</span>}</div>
      <label className="mt-2 flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-primary" checked={chosen.size === preview.records.length} disabled={Boolean(progress)} onChange={event => setChosen(new Set(event.target.checked ? preview.records.map(item => item.id) : []))} />{copy.all}</label>
      <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain rounded-lg border border-border">
        {preview.records.map(item => <li key={item.id}><label className="flex min-h-11 cursor-pointer items-start gap-3 p-3"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" disabled={Boolean(progress)} checked={chosen.has(item.id)} onChange={() => setChosen(current => { const next = new Set(current); if (!next.delete(item.id)) next.add(item.id); return next; })} />
          <span className="min-w-0 text-sm leading-5"><span className="block break-words font-medium">{item.title}</span><span className="text-xs text-muted-foreground">{item.authors || copy.noAuthor}. {item.year || copy.noYear}{item.journal ? `. ${item.journal}` : ''}</span></span></label></li>)}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(progress) || !chosen.size} onClick={() => void save()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{progress && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}{copy.save(chosen.size)}</button>
        {progress ? <button type="button" onClick={() => task.current?.abort()} className={button}>{copy.stop}</button> : <button type="button" onClick={() => setPreview(null)} className={button}>{copy.clear}</button>}
      </div>
    </div>}
  </section>;
}
