import WorkloadOverview from '@/components/learning/WorkloadOverview.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Plus, Save, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import { dueFlashcards, gradeFlashcard, normalizeFlashcardDeck, reconcileFlashcardReload, loadExactFlashcardDeck, FLASHCARD_TARGET_ERROR } from '@/lib/flashcards-domain.mjs';
import { parseFlashcardTsv, exportFlashcardTsv } from '@/lib/flashcard-tsv-import.mjs';

const EMPTY_DECK = { title: '', description: '', course: '', project_id: '', cards: [] };
const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2';
const copyDeck = deck => ({ ...EMPTY_DECK, ...(deck || {}), project_id: deck?.project_id || '', cards: Array.isArray(deck?.cards) ? deck.cards.map(card => ({ ...card })) : [] });
const sameDeck = (left, right) => JSON.stringify(copyDeck(left)) === JSON.stringify(copyDeck(right));

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function Flashcards() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your learning workspace.</div>;
  return <OwnedFlashcards key={user.id} />;
}
function OwnedFlashcards() {
  const { user } = useAuth();
  const ownerRef = useRef(user?.id || null);
  const loadGeneration = useRef(0);
  const operationRef = useRef(false);
  const loadingRef = useRef(false);
  const [params, setParams] = useSearchParams();
  const focusId = params.get('focus') || '';
  const handledFocus = useRef('');
  const targetLoadingRef = useRef(false);
  const [loadingTarget, setLoadingTarget] = useState(false);
  const [focusAttempt, setFocusAttempt] = useState(0);
  const [decks, setDecks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(EMPTY_DECK);
  const [baseline, setBaseline] = useState(EMPTY_DECK);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewQueue, setReviewQueue] = useState([]);
  const [reviewTotal, setReviewTotal] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importText, setImportText] = useState('');
  const dirty = !sameDeck(editor, baseline);

  useWorkspaceSyncRefresh(user?.id, ['study_flashcard_decks', 'projects'], () => {
    if (dirty || saving || reviewSaving || reviewQueue.length > 0) {
      setNotice('Workspace data changed in another tab. Your unsaved deck remains here; your review is preserved. Reload the saved deck before continuing.');
      return;
    }
    void load(ownerRef.current);
  });

  const load = async (ownerId = ownerRef.current) => {
    if (!ownerId || ownerId !== ownerRef.current || operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    const selectedId = selected?.id || null;
    loadingRef.current = true;
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError('');
    const [deckResult, projectResult, selectedResult] = await Promise.allSettled([
      base44.entities.FlashcardDeck.list('-updated_date', 1000, ownerId),
      base44.entities.Project.list('-updated_date', 1000, ownerId),
      selectedId ? base44.entities.FlashcardDeck.get(selectedId, ownerId) : Promise.resolve(null),
    ]);
    if (ownerId !== ownerRef.current || generation !== loadGeneration.current) return;
    if (deckResult.status === 'fulfilled') {
      try {
        const refreshed = reconcileFlashcardReload(deckResult.value, selectedId, selectedResult);
        setDecks(refreshed.decks);
        if (refreshed.selected) {
          setSelected(refreshed.selected);
          setEditor(copyDeck(refreshed.selected));
          setBaseline(copyDeck(refreshed.selected));
          setReviewQueue([]); setReviewTotal(0); setRevealed(false);
          setNotice('Latest saved deck loaded.');
        }
      } catch (failure) { setError(failure.message); }
    } else setError('Flashcard decks could not be loaded. Your current work is unchanged; retry.');
    if (projectResult.status === 'fulfilled') setProjects(projectResult.value);
    else setNotice('Projects could not be loaded. Decks remain available without project links.');
    loadingRef.current = false;
    setLoading(false);
  };

  const reload = () => {
    if (loadingRef.current || operationRef.current || targetLoadingRef.current) return;
    if (selected && (dirty || reviewQueue.length > 0) && !window.confirm('Reload the saved deck? Unsaved edits and the current review session will be discarded only if reload succeeds.')) return;
    handledFocus.current = '';
    setFocusAttempt(value => value + 1);
    void load(ownerRef.current);
  };

  useEffect(() => {
    ownerRef.current = user?.id || null;
    handledFocus.current = '';
    setDecks([]);
    setProjects([]);
    setSelected(null);
    setEditor(EMPTY_DECK);
    setBaseline(EMPTY_DECK);
    setReviewQueue([]);
    setReviewTotal(0);
    setRevealed(false);
    setError('');
    setNotice('');
    if (user?.id) void load(user.id);
    else setLoading(false);
    return () => { ownerRef.current = null; loadGeneration.current += 1; loadingRef.current = false; };
  }, [user?.id]);

  const projectNames = useMemo(() => new Map(projects.map(project => [project.id, project.title || 'Untitled project'])), [projects]);
  const totalCards = decks.reduce((sum, deck) => sum + (Array.isArray(deck.cards) ? deck.cards.length : 0), 0);
  const [reviewDay, setReviewDay] = useState(todayLocal);
  useEffect(() => {
    const refresh = () => setReviewDay(todayLocal());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const dueCount = decks.reduce((sum, deck) => sum + dueFlashcards(deck, reviewDay).length, 0);
  const currentReviewCard = selected?.cards?.find(card => card.id === reviewQueue[0]) || null;

  const clearFocus = () => {
    handledFocus.current = '';
    if (!focusId) return;
    const next = new URLSearchParams(params);
    next.delete('focus');
    setParams(next, { replace: true });
  };

  const createDeck = () => {
    if (operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    if (dirty && !window.confirm('Discard unsaved deck changes?')) return;
    clearFocus();
    setSelected(null);
    setEditor(EMPTY_DECK);
    setBaseline(EMPTY_DECK);
    setReviewQueue([]);
    setReviewTotal(0);
    setRevealed(false);
    setError('');
    setNotice('New deck. Save it before adding cards.');
  };

  const prepareImportedDeck = () => {
    if (!ownerRef.current || operationRef.current || loadingRef.current || reviewQueue.length > 0 || targetLoadingRef.current) return;
    try {
      const pairs = parseFlashcardTsv(importText);
      const day = todayLocal();
      const draft = normalizeFlashcardDeck({
        title: importTitle,
        cards: pairs.map(pair => ({ ...pair, id: crypto.randomUUID(), due_date: day, last_reviewed_date: null, interval: 0, repetitions: 0, ease_factor: 2.5 })),
      });
      if (dirty && !window.confirm('Replace unsaved deck changes with the imported draft?')) return;
      clearFocus();
      setSelected(null);
      setEditor(copyDeck(draft));
      setBaseline(EMPTY_DECK);
      setReviewQueue([]);
      setReviewTotal(0);
      setRevealed(false);
      setImportTitle('');
      setImportText('');
      setError('');
      setNotice('Imported cards are in a new unsaved deck. Review them and choose Save deck to persist.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The cards could not be imported. Current work is unchanged.');
    }
  };

  const exportSavedDeck = () => {
    if (!ownerRef.current || ownerRef.current !== user?.id || operationRef.current || loadingRef.current || !selected || dirty || reviewQueue.length > 0 || targetLoadingRef.current) return;
    try {
      const text = exportFlashcardTsv(selected.cards);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'eylo-flashcards.tsv';
      document.body.append(anchor);
      try { anchor.click(); } finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setError('');
      setNotice('Export prepared locally. Only front and back text is included; review progress and account data are not included.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The deck could not be exported.');
    }
  };

  const chooseDeck = deck => {
    if (operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    if (dirty && !window.confirm('Discard unsaved deck changes?')) return;
    clearFocus();
    const next = copyDeck(deck);
    setSelected(deck);
    setEditor(next);
    setBaseline(next);
    setReviewQueue([]);
    setReviewTotal(0);
    setRevealed(false);
    setError('');
    setNotice('');
  };
  useEffect(() => {
    if (!focusId) {
      handledFocus.current = '';
      setLoadingTarget(false);
      return;
    }
    if (loading || loadingRef.current || saving || reviewSaving || operationRef.current
      || dirty || reviewQueue.length > 0 || !user?.id || handledFocus.current === focusId) {
      setLoadingTarget(false);
      return;
    }
    let active = true;
    const ownerId = ownerRef.current;
    targetLoadingRef.current = true;
    setLoadingTarget(true);
    setError('');
    void loadExactFlashcardDeck({ repository: base44.entities.FlashcardDeck, id: focusId, ownerId }).then(deck => {
      if (!active || ownerRef.current !== ownerId || operationRef.current) return;
      handledFocus.current = focusId;
      setDecks(current => [deck, ...current.filter(value => value.id !== deck.id)]);
      setSelected(deck);
      setEditor(copyDeck(deck));
      setBaseline(copyDeck(deck));
      setReviewQueue([]); setReviewTotal(0); setRevealed(false);
      setNotice('Opened the requested flashcard deck.');
    }).catch(() => {
      if (!active || ownerRef.current !== ownerId) return;
      handledFocus.current = focusId;
      setSelected(null);
      setEditor(EMPTY_DECK);
      setBaseline(EMPTY_DECK);
      setNotice('');
      setError(FLASHCARD_TARGET_ERROR);
    }).finally(() => {
      if (active && ownerRef.current === ownerId) {
        targetLoadingRef.current = false;
        setLoadingTarget(false);
      }
    });
    return () => { active = false; targetLoadingRef.current = false; };
  }, [focusId, loading, saving, reviewSaving, user?.id, dirty, reviewQueue.length, focusAttempt]);

  const saveDeck = async event => {
    event.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId || operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    operationRef.current = true;
    loadGeneration.current += 1;
    setLoading(false);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = normalizeFlashcardDeck(editor);
      const project = projects.find(item => item.id === payload.project_id);
      const savePayload = { ...payload, project_title: project?.title || (payload.project_id === selected?.project_id ? selected?.project_title : '') || '' };
      const saved = selected
        ? await base44.entities.FlashcardDeck.updateIfUnchanged(selected.id, savePayload, selected.updated_date, ownerId)
        : await base44.entities.FlashcardDeck.create(savePayload, ownerId);
      if (ownerId !== ownerRef.current) return;
      setSelected(saved);
      setEditor(copyDeck(saved));
      setBaseline(copyDeck(saved));
      setDecks(current => [saved, ...current.filter(deck => deck.id !== saved.id)]);
      setNotice('Deck saved.');
    } catch (saveError) {
      if (ownerId !== ownerRef.current) return;
      setError(saveError?.code === 'ENTITY_CONFLICT'
        ? 'This deck changed in another tab. Reload the latest version before saving.'
        : saveError?.message || 'The deck could not be saved. Your edits are still here.');
    } finally {
      operationRef.current = false;
      if (ownerRef.current === ownerId) setSaving(false);
    }
  };

  const addCard = () => {
    if (!selected) {
      setError('Save the deck before adding cards.');
      return;
    }
    if (editor.cards.length >= 500) {
      setError('A deck can have at most 500 cards.');
      return;
    }
    setEditor(current => ({
      ...current,
      cards: [...current.cards, {
        id: crypto.randomUUID(), front: '', back: '', due_date: todayLocal(),
        last_reviewed_date: null, interval: 0, repetitions: 0, ease_factor: 2.5,
      }],
    }));
    setError('');
  };

  const updateCardText = (cardId, field, value) => setEditor(current => ({
    ...current,
    cards: current.cards.map(card => card.id === cardId ? { ...card, [field]: value } : card),
  }));

  const removeCard = cardId => setEditor(current => ({ ...current, cards: current.cards.filter(card => card.id !== cardId) }));

  const deleteDeck = async () => {
    if (loadingRef.current || operationRef.current || targetLoadingRef.current || !selected || !window.confirm(`Delete the “${selected.title}” deck and all ${selected.cards?.length || 0} cards?`)) return;
    const ownerId = ownerRef.current;
    if (!ownerId || operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    operationRef.current = true;
    loadGeneration.current += 1;
    setLoading(false);
    setSaving(true);
    try {
      await base44.entities.FlashcardDeck.delete(selected.id, ownerId);
      if (ownerId !== ownerRef.current) return;
      clearFocus();
      setDecks(current => current.filter(deck => deck.id !== selected.id));
      setSelected(null);
      setEditor(EMPTY_DECK);
      setBaseline(EMPTY_DECK);
      setReviewQueue([]);
      setNotice('Deck deleted.');
    } catch (deleteError) {
      if (ownerId === ownerRef.current) setError(deleteError?.message || 'The deck could not be deleted. Retry in a moment.');
    } finally { operationRef.current = false; if (ownerRef.current === ownerId) setSaving(false); }
  };

  const startReview = () => {
    if (operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    if (!selected) return;
    if (dirty && !window.confirm('Discard unsaved deck changes before starting a review?')) return;
    if (dirty) {
      setEditor(copyDeck(selected));
      setBaseline(copyDeck(selected));
    }
    const day = todayLocal();
    setReviewDay(day);
    const due = dueFlashcards(selected, day).map(card => card.id);
    setReviewQueue(due);
    setReviewTotal(due.length);
    setRevealed(false);
    setNotice(due.length ? `${due.length} due card${due.length === 1 ? '' : 's'} in this session.` : 'No cards are due today.');
  };

  const gradeCurrent = async grade => {
    const ownerId = ownerRef.current;
    if (!ownerId || !selected || !currentReviewCard || !revealed || operationRef.current || loadingRef.current || targetLoadingRef.current) return;
    operationRef.current = true;
    loadGeneration.current += 1;
    setLoading(false);
    setReviewSaving(true);
    setError('');
    try {
      const day = todayLocal();
      setReviewDay(day);
      const reviewedCard = gradeFlashcard(currentReviewCard, grade, day);
      const cards = selected.cards.map(card => card.id === reviewedCard.id ? reviewedCard : card);
      const saved = await base44.entities.FlashcardDeck.updateIfUnchanged(selected.id, { cards }, selected.updated_date, ownerId);
      if (ownerId !== ownerRef.current) return;
      setSelected(saved);
      setEditor(copyDeck(saved));
      setBaseline(copyDeck(saved));
      setDecks(current => current.map(deck => deck.id === saved.id ? saved : deck));
      setReviewQueue(current => current.slice(1));
      setRevealed(false);
      setNotice(`Saved review. ${Math.max(0, reviewQueue.length - 1)} card${reviewQueue.length - 1 === 1 ? '' : 's'} remain in this session.`);
    } catch (reviewError) {
      if (ownerId === ownerRef.current) setError(reviewError?.code === 'ENTITY_CONFLICT'
        ? 'This deck changed elsewhere. Reload it before saving this review.'
        : reviewError?.message || 'The review could not be saved. The card remains due.');
    } finally {
      operationRef.current = false;
      if (ownerRef.current === ownerId) setReviewSaving(false);
    }
  };

  return (
    <div className="eylo-page max-w-7xl premium-flashcards-page">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8"><div><p className="eylo-eyebrow">Learning workspace</p><h1 className="eylo-page-heading">Flashcards</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Build real card decks and review them with spaced repetition. Your grades set the next review date.</p></div><div className="flex flex-wrap gap-2"><Link to="/study-planner" className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Study Planner</Link><button type="button" onClick={reload} disabled={loading || loadingTarget || saving || reviewSaving} className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Reload saved deck</button><button type="button" onClick={createDeck} disabled={loading || loadingTarget || saving || reviewSaving} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Plus size={16} /> New deck</button></div></header>

      <div className="mb-8 grid gap-4 sm:grid-cols-3" aria-label="Flashcard summary"><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Decks</p><p className="mt-2 text-2xl font-semibold tabular-nums">{decks.length}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Cards</p><p className="mt-2 text-2xl font-semibold tabular-nums">{totalCards}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Due now</p><p className="mt-2 text-2xl font-semibold tabular-nums">{dueCount}</p></div></div>
      <WorkloadOverview records={decks} today={reviewDay} kind="flashcards" unavailable={loading || loadingTarget || Boolean(error)} />
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span>{error}</span><button type="button" onClick={reload} disabled={loading || loadingTarget || saving || reviewSaving} className="font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Reload</button></div>}
      {loadingTarget && <p role="status" className="mb-4 text-sm text-muted-foreground">Opening requested flashcard deck…</p>}
      {notice && <p role="status" className="mb-4 text-sm text-muted-foreground">{notice}</p>}

      <div className="grid gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm" aria-label="Flashcard decks"><div className="flex items-center justify-between px-2 pb-3"><h2 className="text-sm font-semibold">Your decks</h2><span className="text-xs text-muted-foreground">{decks.length}</span></div>{loading ? <p role="status" className="px-2 py-5 text-sm text-muted-foreground">Loading decks…</p> : decks.length ? <ul className="space-y-1">{decks.map(deck => <li key={deck.id}><button type="button" onClick={() => chooseDeck(deck)} disabled={loading || loadingTarget || saving || reviewSaving} aria-current={selected?.id === deck.id ? 'page' : undefined} className={`w-full rounded-lg px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 ${selected?.id === deck.id ? 'bg-secondary' : 'hover:bg-secondary/60'}`}><span className="block truncate text-sm font-medium">{deck.title}</span><span className="mt-1 block text-[11px] text-muted-foreground">{deck.cards?.length || 0} cards · {dueFlashcards(deck, reviewDay).length} due</span>{deck.course && <span className="mt-1 block truncate text-[10px] text-muted-foreground">{deck.course}</span>}</button></li>)}</ul> : <p className="px-2 py-5 text-sm text-muted-foreground">Create your first deck to begin.</p>}</aside>

        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6" aria-label="Bulk flashcard import">
            <h2 className="mb-2 text-sm font-semibold">Import cards into a new deck</h2>
            <p className="mb-3 text-xs text-muted-foreground">Paste one front and one back per line, separated by a single tab (for example, two columns copied from a spreadsheet). No header row. Up to 500 cards and 1,000,000 characters. Imported cards start with fresh review progress. Nothing is saved until you choose Save deck.</p>
            <fieldset disabled={loading || loadingTarget || saving || reviewSaving || reviewQueue.length > 0} className="min-w-0 space-y-3">
              <label className="block text-xs font-medium text-muted-foreground">Imported deck title<input maxLength={120} value={importTitle} onChange={event => setImportTitle(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2" /></label>
              <label className="block text-xs font-medium text-muted-foreground">Tab-separated cards<textarea rows={4} value={importText} onChange={event => setImportText(event.target.value)} className="mt-1.5 w-full rounded-lg border border-border bg-background p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2" /></label>
              <button type="button" onClick={prepareImportedDeck} disabled={!importTitle.trim() || !importText.trim()} className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Prepare imported deck</button>
            </fieldset>
          </section>
          <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6" aria-label="Deck editor"><form onSubmit={saveDeck}><fieldset disabled={loading || loadingTarget || saving || reviewSaving || reviewQueue.length > 0} className="min-w-0"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">{selected ? 'Edit deck' : 'New deck'}</h2><div className="flex gap-2">{selected && <button type="button" onClick={() => void deleteDeck()} aria-label="Delete deck" className="grid min-h-9 w-9 place-items-center rounded-lg border border-destructive/30 text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Trash2 size={15} /></button>}{selected && <button type="button" onClick={startReview} disabled={!dueFlashcards(selected, reviewDay).length} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><BookOpen size={14} /> Review due cards</button>}<button type="submit" disabled={saving || (!dirty && Boolean(selected))} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Save size={14} />{saving ? 'Saving…' : 'Save deck'}</button></div></div>
            {selected && <div className="mb-4 space-y-1 rounded-xl border border-border/70 bg-background/40 p-3">
              <button type="button" onClick={exportSavedDeck} disabled={dirty || !selected.cards?.length} className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium disabled:opacity-50">Export saved cards (TSV)</button>
              <p className="text-xs text-muted-foreground">Save edits before exporting. This local file includes card text only, not review history or identifiers. Review private content before sharing. Intended for re-import as a new deck; text that cannot be represented safely is rejected.</p>
            </div>}
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted-foreground">Deck title<input required maxLength={120} value={editor.title} onChange={event => setEditor(current => ({ ...current, title: event.target.value }))} placeholder="Cell biology" className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2" /></label><label className="text-xs font-medium text-muted-foreground">Course<input maxLength={160} value={editor.course} onChange={event => setEditor(current => ({ ...current, course: event.target.value }))} placeholder="Optional course name" className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2" /></label><label className="text-xs font-medium text-muted-foreground sm:col-span-2">Description<textarea maxLength={2000} rows={2} value={editor.description} onChange={event => setEditor(current => ({ ...current, description: event.target.value }))} placeholder="What this deck covers" className="mt-1.5 w-full rounded-lg border border-border bg-background p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2" /></label><label className="text-xs font-medium text-muted-foreground sm:col-span-2">Project link<select value={editor.project_id} onChange={event => setEditor(current => ({ ...current, project_id: event.target.value }))} className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><option value="">No project</option>{projects.map(project => <option key={project.id} value={project.id}>{projectNames.get(project.id)}</option>)}</select></label></div>
            <div className="mt-5 border-t border-border pt-4"><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-xs font-semibold">Cards <span className="font-normal text-muted-foreground">({editor.cards.length}/500)</span></h3><button type="button" onClick={addCard} disabled={!selected || editor.cards.length >= 500} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Plus size={13} /> Add card</button></div>
              {!selected && <p className="mb-3 text-[11px] text-muted-foreground">Save the deck before adding cards.</p>}
              {editor.cards.length ? <ul className="space-y-3">{editor.cards.map((card, index) => <li key={card.id} className="grid min-w-0 gap-3 rounded-xl border border-border/70 bg-background/30 p-4 lg:grid-cols-2"><label className="text-[11px] font-medium text-muted-foreground">Front {index + 1}<textarea required maxLength={2000} rows={3} value={card.front} onChange={event => updateCardText(card.id, 'front', event.target.value)} placeholder="Question or prompt" className="mt-1.5 w-full rounded-lg border border-border bg-background p-2.5 text-sm" /></label><label className="text-[11px] font-medium text-muted-foreground">Back {index + 1}<textarea required maxLength={5000} rows={3} value={card.back} onChange={event => updateCardText(card.id, 'back', event.target.value)} placeholder="Answer or explanation" className="mt-1.5 w-full rounded-lg border border-border bg-background p-2.5 text-sm" /></label><div className="flex items-center justify-between text-[10px] text-muted-foreground sm:col-span-2"><span>{card.repetitions ? `Reviewed ${card.repetitions} times · Due ${card.due_date || 'not scheduled'}` : 'New card · Due now'}</span><button type="button" onClick={() => removeCard(card.id)} className="rounded px-2 py-1 text-destructive hover:bg-destructive/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Remove</button></div></li>)}</ul> : <p className="rounded-lg border border-dashed border-border px-4 py-7 text-center text-xs text-muted-foreground">No cards in this deck yet.</p>}
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground">Project: {editor.project_id ? projectNames.get(editor.project_id) || selected?.project_title || 'Linked project' : 'None'} · Review progress is stored with each card.</p>
          </fieldset></form></section>

          {reviewQueue.length > 0 && currentReviewCard && <section className="rounded-2xl border border-primary/20 bg-card p-6 shadow-sm sm:p-8" aria-label="Flashcard review session"><div className="mb-4 flex items-center justify-between gap-3"><div><p className="eylo-eyebrow">Review session</p><h2 className="text-sm font-semibold">Card {reviewTotal - reviewQueue.length + 1} of {reviewTotal}</h2></div><span className="text-xs text-muted-foreground">{reviewQueue.length} left</span></div><div className="grid min-h-40 place-items-center rounded-xl border border-border bg-background p-5 text-center"><p className="max-w-2xl whitespace-pre-wrap text-lg font-medium">{revealed ? currentReviewCard.back : currentReviewCard.front}</p></div>{!revealed ? <button type="button" onClick={() => setRevealed(true)} disabled={loading || loadingTarget || reviewSaving} className="mt-4 min-h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Show answer</button> : <div className="mt-4"><p className="mb-2 text-center text-xs text-muted-foreground">How well did you recall it?</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[[0, 'Again'], [3, 'Hard'], [4, 'Good'], [5, 'Easy']].map(([grade, label]) => <button type="button" key={grade} onClick={() => void gradeCurrent(grade)} disabled={loading || loadingTarget || reviewSaving} className="min-h-10 rounded-lg border border-border text-sm font-medium hover:bg-secondary disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">{label}</button>)}</div></div>}</section>}
          {reviewQueue.length === 0 && selected && <div role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">{dueFlashcards(selected, reviewDay).length ? 'Start a review session when you are ready.' : 'No cards are due today.'}</div>}
        </div>
      </div>
    </div>
  );
}

