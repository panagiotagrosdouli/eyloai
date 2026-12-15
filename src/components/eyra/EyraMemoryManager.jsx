import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession, invalidateAuthentication, requireSupabase } from '@/lib/supabaseClient';
import { environment } from '@/lib/config/env';
import { sessionRequest, readProtectedJson } from '@/lib/auth/sessionRequest.mjs';
import { createEyraMemoryForOwner } from '@/lib/eyra-memory-owner.mjs';

import { MEMORY_CATEGORIES as CATEGORIES, MEMORY_LIST_LIMIT, filterMemoryView } from '@/lib/eyra-memory-view.mjs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUTTON = 'min-h-11 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50';
const INPUT = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm';

function schemaUnavailable(error) {
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(String(error?.code || ''));
}

function safeError(error) {
  return schemaUnavailable(error)
    ? 'Long-term memory is not available until its database migration is deployed.'
    : 'The memory operation could not be confirmed. Reload memory before retrying.';
}

export default function EyraMemoryManager() {
  const { user } = useAuth();
  return <MemoryForAccount key={user?.id || 'anonymous'} accountId={user?.id} />;
}

function MemoryForAccount({ accountId }) {
  const operation = useRef(null);
  const [ownerId, setOwnerId] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [memories, setMemories] = useState([]);
  const [category, setCategory] = useState('preference');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryCategory, setMemoryCategory] = useState('all');
  const [memoryExpiry, setMemoryExpiry] = useState('all');

  const ownerSession = useCallback(async (signal) => {
    if (!accountId) throw new Error('Authentication required.');
    const session = await getUsableSession({ required: true, validate: true, expectedUserId: accountId, signal });
    signal.throwIfAborted();
    if (session.user.id !== accountId) throw new Error('Account changed.');
    const memory = createEyraMemoryForOwner({
      ownerId: accountId, config: environment, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      request: (url, init, expectedUserId) => sessionRequest(url, init, {
        auth: requireSupabase().auth, getUsableSession, invalidateAuthentication, expectedUserId,
      }),
      readJson: readProtectedJson,
    });
    return { owner: session.user.id, memory };
  }, [accountId]);

  const run = useCallback(async (work, { resetOnFailure = false } = {}) => {
    if (!accountId || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    setBusy(true); setError(''); setNotice('');
    try {
      const session = await ownerSession(signal);
      await work(session, signal);
    } catch (cause) {
      if (!signal.aborted) {
        if (resetOnFailure) {
          setOwnerId(null); setEnabled(false); setMemories([]);
          setContent(''); setEditingId(null); setMemoryQuery(''); setMemoryCategory('all'); setMemoryExpiry('all');
        }
        setError(safeError(cause));
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        if (!signal.aborted) setBusy(false);
      }
    }
  }, [accountId, ownerSession]);

  const readMemory = useCallback(async ({ owner, memory }, signal) => {
    const verified = await memory.read();
    await ownerSession(signal);
    signal.throwIfAborted();
    setOwnerId(owner);
    setEnabled(verified.enabled);
    setMemories(verified.rows);
  }, [ownerSession]);

  const load = useCallback(() => run(readMemory, { resetOnFailure: true }), [run, readMemory]);

  useEffect(() => {
    void load();
    return () => {
      operation.current?.abort();
      operation.current = null;
    };
  }, [load]);

  async function changeConsent(next) {
    if (ownerId !== accountId) return;
    await run(async ({ memory }, signal) => {
      await memory.consent(next);
      await ownerSession(signal);
      signal.throwIfAborted();
      setEnabled(next);
      if (!next) { setContent(''); setEditingId(null); }
      setNotice(next
        ? 'Long-term memory enabled. EYRA can use only entries you save here for personalization.'
        : 'Long-term memory disabled. Saved entries remain visible here until you delete them.');
    }, { resetOnFailure: true });
  }

  async function save(event) {
    event.preventDefault();
    if (!enabled || ownerId !== accountId) { setError('Enable memory before saving an entry.'); return; }
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 2000 || !CATEGORIES.includes(category)) {
      setError('Choose a category and enter 1–2,000 characters.'); return;
    }
    await run(async ({ owner, memory }, signal) => {
      await memory.save({ id: editingId, category, content: trimmed });
      await ownerSession(signal);
      signal.throwIfAborted();
      setContent(''); setEditingId(null);
      await readMemory({ owner, memory }, signal);
      signal.throwIfAborted();
      setNotice('Memory saved with user-asserted provenance.');
    }, { resetOnFailure: true });
  }

  async function remove(id) {
    if (!UUID.test(id || '') || ownerId !== accountId) return;
    await run(async ({ memory }, signal) => {
      await memory.remove(id);
      await ownerSession(signal);
      signal.throwIfAborted();
      setMemories(rows => rows.filter(row => row.id !== id));
      if (editingId === id) { setEditingId(null); setContent(''); }
      setNotice('Memory entry deleted from saved memory. This does not remove conversation text.');
    }, { resetOnFailure: true });
  }

  const visibleMemories = ownerId === accountId ? filterMemoryView(memories, ownerId, { query: memoryQuery, category: memoryCategory, expiry: memoryExpiry }) : [];
  return (
    <section aria-labelledby="eyra-long-term-memory" className="space-y-4 rounded-xl border border-border p-4">
      <div>
        <h2 id="eyra-long-term-memory" className="font-semibold">Optional long-term EYRA memory</h2>
        <p className="mt-1 text-sm text-muted-foreground">Entries are saved only when you write them here. They are your assertions, not verified facts or scientific evidence. Entries are excluded from retrieval after their expiry date (90 days by default). Expired entries remain stored until deleted.</p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={enabled} disabled={busy || !accountId || ownerId !== accountId} onChange={event => changeConsent(event.target.checked)} />
        Allow EYRA to retrieve these saved entries when relevant
      </label>
      <button type="button" className={BUTTON} disabled={busy || !accountId} onClick={load}>Reload memory</button>
      <form className="space-y-3" onSubmit={save}>
        <label className="block text-sm">Category
          <select className={INPUT} value={category} onChange={event => setCategory(event.target.value)} disabled={busy || !enabled || ownerId !== accountId}>
            {CATEGORIES.map(value => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
          </select>
        </label>
        <label className="block text-sm">Memory entry
          <textarea className={`${INPUT} min-h-24 py-3`} value={content} maxLength={2000} onChange={event => setContent(event.target.value)} disabled={busy || !enabled || ownerId !== accountId} placeholder="For example: I prefer Greek explanations and concise study plans." />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={BUTTON} type="submit" disabled={busy || !enabled || ownerId !== accountId}>{editingId ? 'Save changes' : 'Save memory'}</button>
          {editingId && <button className={BUTTON} type="button" disabled={busy} onClick={() => { setEditingId(null); setContent(''); }}>Cancel edit</button>}
        </div>
      </form>
      {ownerId === accountId && memories.length >= MEMORY_LIST_LIMIT && <p role="status" className="text-xs text-muted-foreground">Showing the latest 50 memory entries. Older entries may exist.</p>}
      {ownerId === accountId && memories.length > 0 && <div className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold text-sm">Find saved memories</h3>
        <p className="text-xs text-muted-foreground">Search is local to the loaded entries, not semantic retrieval by EYRA. Disabled or expired entries may still be inspected and deleted here.</p>
        <label className="block text-xs font-medium">Search content<input type="search" className={INPUT} maxLength={200} value={memoryQuery} onChange={event => setMemoryQuery(event.target.value)} /></label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-xs font-medium">Filter category<select className={INPUT} value={memoryCategory} onChange={event => setMemoryCategory(event.target.value)}><option value="all">All categories</option>{CATEGORIES.map(value => <option key={value} value={value}>{value.replace('_',' ')}</option>)}</select></label>
          <label className="block text-xs font-medium">Expiry<select className={INPUT} value={memoryExpiry} onChange={event => setMemoryExpiry(event.target.value)}><option value="all">All entries</option><option value="active">Not expired</option><option value="expired">Expired</option></select></label>
        </div>
        <p role="status" className="text-xs text-muted-foreground">{visibleMemories.length} of {memories.length} loaded entries match.</p>
      </div>}
      <ul className="space-y-3">
        {visibleMemories.map(row => (
          <li key={row.id} className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">{row.category.replace('_', ' ')} · user assertion · expires {new Date(row.expires_at).toLocaleDateString()}</p>
            <p className="whitespace-pre-wrap text-sm">{row.content}</p>
            <div className="flex gap-2">
              <button type="button" className={BUTTON} disabled={busy || !enabled} onClick={() => { setEditingId(row.id); setCategory(row.category); setContent(row.content); setError(''); }}>Edit</button>
              <button type="button" className={BUTTON} disabled={busy} onClick={() => remove(row.id)}>Delete permanently</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
