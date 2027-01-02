import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Loader2, MessageSquare, Plus, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ManuscriptTools from '@/components/documents/ManuscriptTools';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { useAuth } from '@/lib/AuthContext';
import { fill } from '@/lib/pdf-copy.mjs';
import { SHARED_COPY } from '@/lib/shared-copy.mjs';
import { supabase } from '@/lib/supabaseClient';
import { mergeText, moveCursor } from '@/lib/text-merge.mjs';
import { createSharedDocuments } from '@/services/shared-documents';

const service = createSharedDocuments(supabase);
const ROLES = ['viewer', 'commenter', 'editor'];
const SAVE_DELAY = 1200;
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50';
const main = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50';
const field = 'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground';
const problem = (copy, error) => copy.errors[error?.code] || copy.errors.OTHER;
/** Only what a reference list needs travels with a shared document. */
const referenceSnapshot = paper => Object.fromEntries(['id', 'title', 'authors', 'authorships', 'year', 'doi', 'url', 'source', 'journal', 'citation_metadata', 'is_retracted', 'publication_status'].filter(key => paper[key] !== undefined).map(key => [key, paper[key]]));

export default function SharedDocuments() {
  const { user } = useAuth();
  const { id } = useParams();
  const { locale } = useInterfaceLocale();
  const copy = SHARED_COPY[locale] || SHARED_COPY.en;
  if (!user?.id) return null;
  return <div lang={locale} className="eylo-page">{id ? <Editor key={`${user.id}:${id}`} id={id} ownerId={user.id} copy={copy} locale={locale} /> : <List key={user.id} ownerId={user.id} copy={copy} locale={locale} />}</div>;
}

function List({ ownerId, copy, locale }) {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading', items: [], error: '' });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setState(current => ({ ...current, status: 'loading' }));
    service.list().then(items => setState({ status: 'ready', items, error: '' })).catch(error => setState({ status: 'failed', items: [], error: problem(copy, error) }));
  }, [copy]);
  useEffect(load, [load]);
  const create = async () => {
    setBusy(true);
    try { navigate(`/shared/${(await service.create(copy.untitled, '', [])).id}`); }
    catch (error) { setState(current => ({ ...current, error: problem(copy, error) })); setBusy(false); }
  };
  return <>
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="eylo-page-heading">{copy.title}</h1><p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">{copy.intro}</p></div>
      <button type="button" disabled={busy || state.status !== 'ready'} onClick={create} className={main}>{busy ? <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}{copy.create}</button>
    </header>
    {state.error && <p role="alert" className="mb-4 rounded-lg border border-border bg-card p-4 text-sm">{state.error} {state.status === 'failed' && <button type="button" onClick={load} className="min-h-11 font-semibold text-primary underline">{copy.retry}</button>}</p>}
    {state.status === 'loading' ? <p role="status" className="text-sm text-muted-foreground">{copy.loading}</p>
      : state.status === 'ready' && !state.items.length ? <section className="rounded-2xl border border-dashed border-border px-5 py-14 text-center"><h2 className="text-lg font-semibold">{copy.empty}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{copy.emptyHelp}</p></section>
      : <ul className="divide-y divide-border rounded-xl border border-border bg-card">{state.items.map(item => <li key={item.id}><Link to={`/shared/${item.id}`} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-secondary/50">
        <span className="min-w-0 break-words font-semibold">{item.title}</span><span className="text-sm text-muted-foreground">{item.user_id === ownerId ? copy.yours : copy.shared}. {fill(copy.updated, { date: new Date(item.updated_date).toLocaleDateString(locale) })}</span></Link></li>)}</ul>}
  </>;
}

function Editor({ id, ownerId, copy, locale }) {
  const navigate = useNavigate();
  const [document_, setDocument] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [members, setMembers] = useState([]);
  const [comments, setComments] = useState([]);
  const [versions, setVersions] = useState([]);
  const [names, setNames] = useState({});
  const [people, setPeople] = useState([]);
  const [status, setStatus] = useState('loading');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const editor = useRef(null);
  // `base` is the text both sides started from: the last version this page knows.
  const live = useRef({ base: null, title: '', body: '', references: [], referencesChanged: false, saving: false, gone: false, cursor: null });
  const timer = useRef(0);
  const nameOf = useCallback(userId => userId === ownerId ? copy.you : names[userId] || copy.someone, [copy, names, ownerId]);

  const role = !document_ ? '' : document_.user_id === ownerId ? 'owner' : members.find(item => item.user_id === ownerId)?.role || 'viewer';
  const canEdit = role === 'owner' || role === 'editor';
  const canComment = canEdit || role === 'commenter';

  const show = useCallback((nextTitle, nextBody) => {
    const current = live.current;
    if (nextBody !== current.body && editor.current && document.activeElement === editor.current) {
      current.cursor = [moveCursor(current.body, nextBody, editor.current.selectionStart), moveCursor(current.body, nextBody, editor.current.selectionEnd)];
    }
    current.title = nextTitle; current.body = nextBody;
    setTitle(nextTitle); setBody(nextBody);
  }, []);
  useEffect(() => {
    if (!live.current.cursor || !editor.current) return;
    editor.current.setSelectionRange(...live.current.cursor);
    live.current.cursor = null;
  }, [body]);

  const receive = useCallback(remote => {
    const current = live.current, { base } = current;
    if (base && remote.version <= base.version) return;
    if (!base) { current.references = remote.reference_papers || []; show(remote.title, remote.body); }
    else {
      const merged = mergeText(base.body, current.body, remote.body);
      const mineChanged = current.body !== base.body;
      const known = new Set((remote.reference_papers || []).map(item => item.id));
      current.references = [...(remote.reference_papers || []), ...current.references.filter(item => !known.has(item.id))];
      show(current.title !== base.title ? current.title : remote.title, merged.text);
      if (merged.conflicts) setNotice(fill(copy.conflict, { n: merged.conflicts }));
      else if (mineChanged && remote.updated_by !== ownerId) setNotice(fill(copy.merged, { name: names[remote.updated_by] || copy.someone }));
    }
    current.base = remote;
    setDocument(remote);
  }, [copy, names, ownerId, show]);

  const changed = () => { const { base, title: a, body: b, referencesChanged } = live.current; return Boolean(base) && (a !== base.title || b !== base.body || referencesChanged); };
  const save = useCallback(async () => {
    const current = live.current;
    if (current.saving || current.gone || !changed() || !current.title.trim()) return;
    current.saving = true;
    setStatus('saving');
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const sent = { title: current.title, body: current.body, references: current.references };
        current.referencesChanged = false;
        try {
          const savedRow = await service.save(id, current.base.version, sent.title, sent.body, sent.references);
          current.base = savedRow; setDocument(savedRow); setStatus('saved');
          break;
        } catch (failure) {
          current.referencesChanged = true;
          if (failure.code !== 'STALE') throw failure;
          receive(await service.get(id));
        }
      }
    } catch (failure) {
      if (['FORBIDDEN', 'NOT_FOUND'].includes(failure.code)) { current.gone = true; setStatus('lost'); }
      else { setStatus('offline'); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(), 6000); }
    } finally { current.saving = false; }
    if (!current.gone && changed()) { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(), SAVE_DELAY); }
  }, [id, receive]);
  const edit = (nextTitle, nextBody) => {
    live.current.title = nextTitle; live.current.body = nextBody;
    setTitle(nextTitle); setBody(nextBody); setStatus('unsaved');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY);
  };

  const refresh = useCallback(async () => {
    try {
      const [version, nextComments, nextMembers] = await Promise.all([service.head(id), service.comments(id), service.members(id)]);
      if (version === null) throw Object.assign(new Error('Gone'), { code: 'NOT_FOUND' });
      setComments(nextComments); setMembers(nextMembers);
      if (!live.current.saving && version > (live.current.base?.version || 0)) receive(await service.get(id));
    } catch (failure) { if (['NOT_FOUND', 'FORBIDDEN'].includes(failure.code)) { live.current.gone = true; setStatus('lost'); } }
  }, [id, receive]);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    let active = true;
    Promise.all([service.get(id), service.members(id), service.comments(id)]).then(([row, memberRows, commentRows]) => {
      if (!active) return;
      receive(row); setMembers(memberRows); setComments(commentRows); setStatus('saved');
      if (row.user_id === ownerId) service.people(ownerId).then(list => { if (active) setPeople(list); }).catch(() => {});
    }).catch(failure => { if (active) { setStatus('failed'); setError(problem(copy, failure)); } });
    const stop = service.watch(id, () => void refreshRef.current());
    const warn = event => { if (changed()) { event.preventDefault(); void save(); } };
    window.addEventListener('beforeunload', warn);
    return () => { active = false; stop(); window.clearTimeout(timer.current); window.removeEventListener('beforeunload', warn); if (changed()) void save(); };
  // The document is opened once; later changes arrive through `watch`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ownerId]);

  const userIds = useMemo(() => [...new Set([document_?.user_id, document_?.updated_by, ...members.map(item => item.user_id), ...comments.map(item => item.user_id), ...versions.map(item => item.user_id)].filter(item => item && item !== ownerId))].sort().join(), [document_, members, comments, versions, ownerId]);
  useEffect(() => { if (userIds) service.names(userIds.split(',')).then(rows => setNames(Object.fromEntries(rows.map(row => [row.user_id, row.display_name])))).catch(() => {}); }, [userIds]);

  const act = async job => { setError(''); try { await job(); await refresh(); return true; } catch (failure) { setError(problem(copy, failure)); return false; } };
  const insert = text => {
    const { selectionStart: from, selectionEnd: to } = editor.current;
    const after = text.startsWith('[') && /^[\p{L}\p{N}]/u.test(body.slice(to)) ? ' ' : '', before = text.startsWith('[') && from > 0 && !/[\s(]/.test(body[from - 1]) ? ' ' : '';
    edit(title, body.slice(0, from) + before + text + after + body.slice(to));
  };
  const addReferences = papers => {
    const current = live.current;
    const next = new Map(current.references.map(item => [item.id, item]));
    for (const paper of papers) if (!next.has(paper.id) || (paper.citation_metadata && !next.get(paper.id).citation_metadata)) next.set(paper.id, referenceSnapshot(paper));
    if (JSON.stringify([...next.values()]) === JSON.stringify(current.references)) return;
    current.references = [...next.values()]; current.referencesChanged = true;
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(), SAVE_DELAY);
  };

  if (status === 'loading') return <p role="status" className="text-sm text-muted-foreground">{copy.loading}</p>;
  if (status === 'failed') return <><p role="alert" className="rounded-lg border border-border bg-card p-4 text-sm">{error}</p><Link to="/shared" className={`${button} mt-4`}><ArrowLeft size={16} aria-hidden="true" />{copy.back}</Link></>;
  const open = comments.filter(item => !item.parent_id && !item.resolved_date), closed = comments.filter(item => !item.parent_id && item.resolved_date);
  const thread = item => <CommentThread key={item.id} item={item} replies={comments.filter(reply => reply.parent_id === item.id)} {...{ copy, locale, nameOf, canComment, ownerId, act }} canResolve={canEdit || (canComment && item.user_id === ownerId)} isOwner={role === 'owner'} documentId={id} />;

  return <>
    <Link to="/shared" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" />{copy.back}</Link>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="sr-only">{title || copy.untitled}</h1>
      <label className="min-w-0 flex-1 basis-72 text-xs font-semibold text-muted-foreground">{copy.titleLabel}<input value={title} readOnly={!canEdit || status === 'lost'} maxLength={240} onChange={event => edit(event.target.value, body)} className="mt-1 block min-h-12 w-full rounded-lg border border-border bg-background px-3 text-lg font-semibold text-foreground" /></label>
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{status === 'lost' ? '' : canEdit ? copy[status] : role === 'commenter' ? copy.canComment : copy.readOnly}</p>
    </div>
    {status === 'lost' && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{copy.lost}</p>}
    {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{error}</p>}
    {notice && <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-sky-600/40 bg-sky-500/10 p-3 text-sm leading-6"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="OK" className="grid h-8 w-8 shrink-0 place-items-center"><X size={16} aria-hidden="true" /></button></div>}

    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <label htmlFor="shared-body" className="text-xs font-semibold text-muted-foreground">{copy.body}</label>
        <textarea id="shared-body" ref={editor} value={body} readOnly={!canEdit || status === 'lost'} maxLength={200000} spellCheck onChange={event => edit(title, event.target.value)} className="mt-1 min-h-[60vh] w-full resize-y rounded-xl border border-border bg-background p-4 font-mono text-base leading-7 text-foreground sm:p-6" />
        {canEdit && <ManuscriptTools ownerId={ownerId} body={body} name={title} disabled={status === 'lost'} onInsert={insert} extraPapers={live.current.references} onCite={addReferences} />}
      </div>
      <aside className="min-w-0 space-y-8">
        <section aria-labelledby="shared-comments"><h2 id="shared-comments" className="mb-3 flex items-center gap-2 text-lg font-semibold"><MessageSquare size={18} aria-hidden="true" />{copy.comments}</h2>
          {canComment && <NewComment copy={copy} selection={() => { const area = editor.current; return area ? body.slice(area.selectionStart, area.selectionEnd).trim().slice(0, 500) : ''; }} onSend={(text, quote) => act(() => service.comment(id, text, quote))} />}
          {open.length ? <ul className="mt-4 space-y-4">{open.map(thread)}</ul> : <p className="mt-3 text-sm text-muted-foreground">{copy.noComments}</p>}
          {closed.length > 0 && <details className="mt-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{fill(copy.resolved, { n: closed.length })}</summary><ul className="space-y-4">{closed.map(thread)}</ul></details>}
        </section>
        <People {...{ id, copy, members, people, role, ownerId, nameOf, act }} document={document_} onLeave={async () => { const own = members.find(item => item.user_id === ownerId); if (own && window.confirm(copy.leaveAsk)) { live.current.gone = true; await service.removeMember(own.id).catch(() => {}); navigate('/shared'); } }} />
        <details onToggle={event => { if (event.currentTarget.open) service.versions(id).then(setVersions).catch(failure => setError(problem(copy, failure))); }}><summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">{copy.history}</summary>
          <ol className="divide-y divide-border">{versions.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{nameOf(item.user_id)}, {new Date(item.created_date).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
            {canEdit && item.version !== document_.version && <button type="button" onClick={async () => { if (!window.confirm(fill(copy.restoreAsk, { n: item.version }))) return; try { const row = await service.version(item.id); edit(row.title, row.body); } catch (failure) { setError(problem(copy, failure)); } }} className="min-h-11 font-semibold text-primary underline underline-offset-4">{copy.restore}</button>}</li>)}</ol>
        </details>
        {role === 'owner' && <button type="button" onClick={async () => { if (!window.confirm(copy.deleteAsk)) return; live.current.gone = true; try { await service.remove(id); navigate('/shared'); } catch (failure) { live.current.gone = false; setError(problem(copy, failure)); } }} className="min-h-11 text-sm font-semibold text-destructive underline underline-offset-4">{copy.deleteDoc}</button>}
      </aside>
    </div>
  </>;
}

function NewComment({ copy, selection, onSend }) {
  const [text, setText] = useState('');
  const [quote, setQuote] = useState('');
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async event => { event.preventDefault(); if (!text.trim() || busy) return; setBusy(true); if (await onSend(text.trim(), quote)) { setText(''); setQuote(''); } setBusy(false); }}>
    <label className="text-sm font-semibold">{copy.commentLabel}<textarea rows={2} maxLength={4000} value={text} onFocus={() => { const selected = selection(); if (selected) setQuote(selected); }} onChange={event => setText(event.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background p-3 text-sm font-normal leading-6 text-foreground" /></label>
    {quote ? <p className="mt-1 flex items-start justify-between gap-2 text-xs leading-5 text-muted-foreground"><span className="line-clamp-2 break-words">{fill(copy.onText, { quote })}</span><button type="button" onClick={() => setQuote('')} aria-label={copy.delete} className="grid h-8 w-8 shrink-0 place-items-center"><X size={14} aria-hidden="true" /></button></p> : <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.selectHint}</p>}
    <button type="submit" disabled={busy || !text.trim()} className={`${button} mt-2`}>{copy.comment}</button>
  </form>;
}

function CommentThread({ item, replies, copy, locale, nameOf, canComment, canResolve, isOwner, ownerId, act, documentId }) {
  const [reply, setReply] = useState('');
  const line = entry => <div key={entry.id}><p className="text-xs text-muted-foreground"><strong className="text-foreground">{nameOf(entry.user_id)}</strong>, {new Date(entry.created_date).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{entry.body}</p>{(entry.user_id === ownerId || isOwner) && <button type="button" onClick={() => void act(() => service.removeComment(entry.id))} className="min-h-8 text-xs text-muted-foreground underline">{copy.delete}</button>}</div>;
  return <li className="rounded-xl border border-border bg-card p-3">
    {item.quote && <blockquote className="mb-2 line-clamp-3 break-words rounded bg-amber-300/25 px-2 py-1 text-xs leading-5">{item.quote}</blockquote>}
    {line(item)}
    {replies.length > 0 && <div className="mt-3 space-y-3 border-l-2 border-border pl-3">{replies.map(line)}</div>}
    {canComment && !item.resolved_date && <form onSubmit={async event => { event.preventDefault(); if (reply.trim() && await act(() => service.comment(documentId, reply.trim(), '', item.id))) setReply(''); }} className="mt-3 flex gap-2"><input aria-label={copy.reply} placeholder={copy.reply} maxLength={4000} value={reply} onChange={event => setReply(event.target.value)} className={field} /><button type="submit" disabled={!reply.trim()} className={`${button} shrink-0 whitespace-nowrap`}>{copy.send}</button></form>}
    {canResolve && <button type="button" onClick={() => void act(() => service.resolve(item.id, !item.resolved_date))} className="mt-1 min-h-11 text-sm font-semibold text-primary">{item.resolved_date ? copy.reopen : copy.resolve}</button>}
  </li>;
}

function People({ id, copy, members, people, role, ownerId, nameOf, document: item, act, onLeave }) {
  const [person, setPerson] = useState('');
  const [access, setAccess] = useState('commenter');
  const available = people.filter(entry => !members.some(member => member.user_id === entry.user_id));
  return <section aria-labelledby="shared-people"><h2 id="shared-people" className="mb-3 text-lg font-semibold">{copy.people}</h2>
    <ul className="divide-y divide-border">
      <li className="flex min-h-11 items-center justify-between gap-3 text-sm"><span>{nameOf(item.user_id)}</span><span className="text-muted-foreground">{copy.owner}</span></li>
      {members.map(member => <li key={member.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-1 text-sm"><span className="min-w-0 break-words">{people.find(entry => entry.user_id === member.user_id)?.display_name || nameOf(member.user_id)}</span>
        {role === 'owner' ? <span className="flex items-center"><select aria-label={`${copy.role}: ${nameOf(member.user_id)}`} value={member.role} onChange={event => void act(() => service.share(id, member.user_id, event.target.value))} className="min-h-11 rounded-lg border border-border bg-background px-2 text-foreground">{ROLES.map(value => <option key={value} value={value}>{copy[value]}</option>)}</select><button type="button" onClick={() => void act(() => service.removeMember(member.id))} aria-label={fill(copy.remove, { name: people.find(entry => entry.user_id === member.user_id)?.display_name || nameOf(member.user_id) })} className="grid h-11 w-11 place-items-center"><X size={16} aria-hidden="true" /></button></span> : <span className="text-muted-foreground">{copy[member.role]}</span>}</li>)}
    </ul>
    {role === 'owner' && (available.length ? <form onSubmit={async event => { event.preventDefault(); if (person && await act(() => service.share(id, person, access))) setPerson(''); }} className="mt-3 grid gap-2">
      <select aria-label={copy.person} value={person} onChange={event => setPerson(event.target.value)} className={field}><option value="">{copy.choose}</option>{available.map(entry => <option key={entry.user_id} value={entry.user_id}>{entry.display_name}</option>)}</select>
      <div className="flex gap-2"><select aria-label={copy.role} value={access} onChange={event => setAccess(event.target.value)} className={field}>{ROLES.map(value => <option key={value} value={value}>{copy[value]}</option>)}</select><button type="submit" disabled={!person} className={button}>{copy.add}</button></div>
    </form> : !members.length && <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.noPeople} <Link to="/collaboration/connect" className="font-semibold text-primary underline">{copy.connect}</Link></p>)}
    {role !== 'owner' && members.some(member => member.user_id === ownerId) && <button type="button" onClick={onLeave} className="mt-2 min-h-11 text-sm font-semibold text-destructive underline underline-offset-4">{copy.leave}</button>}
  </section>;
}
