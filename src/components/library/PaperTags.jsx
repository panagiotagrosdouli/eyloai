import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';

const COPY = {
  en: { add: 'Add tag', label: 'New tag', save: 'Add', remove: tag => `Remove tag ${tag}`, failed: 'The tag could not be saved.' },
  el: { add: 'Προσθήκη ετικέτας', label: 'Νέα ετικέτα', save: 'Προσθήκη', remove: tag => `Αφαίρεση ετικέτας ${tag}`, failed: 'Η ετικέτα δεν αποθηκεύτηκε.' },
};
export const paperTags = paper => (Array.isArray(paper?.tags) ? paper.tags : []).filter(tag => typeof tag === 'string' && tag.trim()).slice(0, 20);

export default function PaperTags({ paper, ownerId, onChange }) {
  const { locale } = useInterfaceLocale();
  const copy = COPY[locale] || COPY.en;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tags = paperTags(paper);
  const store = async next => {
    setBusy(true); setError('');
    try { await base44.entities.SavedPaper.update(paper.id, { tags: next }, ownerId); onChange(paper.id, next); setValue(''); setOpen(false); }
    catch { setError(copy.failed); }
    finally { setBusy(false); }
  };
  const submit = event => {
    event.preventDefault();
    const tag = value.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!tag) return;
    if (tags.some(item => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) { setValue(''); setOpen(false); return; }
    void store([...tags, tag].slice(0, 20));
  };
  return <div className="mt-2 flex flex-wrap items-center gap-2">
    {tags.map(tag => <span key={tag} className="inline-flex items-center rounded-full bg-secondary pl-3 text-xs font-medium">{tag}<button type="button" disabled={busy} onClick={() => void store(tags.filter(item => item !== tag))} aria-label={copy.remove(tag)} className="grid h-8 w-8 place-items-center rounded-full hover:text-destructive"><X size={12} aria-hidden="true" /></button></span>)}
    {open ? <form onSubmit={submit} className="flex items-center gap-2"><input autoFocus aria-label={copy.label} value={value} maxLength={60} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }} className="h-9 w-36 rounded-lg border border-border bg-background px-2 text-sm text-foreground" /><button type="submit" disabled={busy || !value.trim()} className="disabled:opacity-50 h-9 rounded-lg border border-border px-3 text-xs font-semibold">{copy.save}</button></form>
      : tags.length < 20 && <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-[11px] font-medium hover:bg-muted"><Plus size={12} aria-hidden="true" />{copy.add}</button>}
    {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
  </div>;
}
