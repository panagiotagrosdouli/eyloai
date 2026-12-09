import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';

const CATEGORIES = ['preference', 'interest', 'goal', 'project_context', 'other'];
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

  const ownerSession = useCallback(async (signal) => {
    if (!accountId) throw new Error('Authentication required.');
    const session = await getUsableSession({ required: true, validate: true, expectedUserId: accountId, signal });
    signal.throwIfAborted();
    if (session.user.id !== accountId) throw new Error('Account changed.');
    return { owner: session.user.id, client: requireSupabase() };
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
          setContent(''); setEditingId(null);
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

  const readMemory = useCallback(async ({ owner, client }, signal) => {
    const [preference, saved] = await Promise.all([
      client.from('eyra_memory_preferences').select('user_id,long_term_memory_enabled').eq('user_id', owner).abortSignal(signal).maybeSingle(),
      client.from('eyra_memories').select('id,user_id,category,content,provenance,created_date,expires_at').eq('user_id', owner).order('updated_date', { ascending: false }).limit(50).abortSignal(signal),
    ]);
    await ownerSession(signal);
    signal.throwIfAborted();
    if (preference.error) throw preference.error;
    if (saved.error) throw saved.error;
    if (preference.data && preference.data.user_id !== owner) throw new Error('Memory settings could not be verified.');
    if (!Array.isArray(saved.data) || saved.data.some(row => row.user_id !== owner || !UUID.test(row.id)
      || !CATEGORIES.includes(row.category) || row.provenance !== 'user_asserted')) {
      throw new Error('Saved memory records could not be verified.');
    }
    setOwnerId(owner);
    setEnabled(preference.data?.long_term_memory_enabled === true);
    setMemories(saved.data);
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
    await run(async ({ owner, client }, signal) => {
      const { data, error: rpcError } = await client.rpc('set_eyra_memory_consent', { p_enabled: next }).abortSignal(signal);
      await ownerSession(signal);
      signal.throwIfAborted();
      if (rpcError) throw rpcError;
      const receipt = Array.isArray(data) ? data[0] : data;
      if (!receipt || receipt.user_id !== owner || receipt.long_term_memory_enabled !== next) throw new Error('Consent change was not confirmed.');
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
    await run(async ({ owner, client }, signal) => {
      const query = editingId
        ? client.from('eyra_memories').update({ category, content: trimmed }).eq('id', editingId).eq('user_id', owner)
        : client.from('eyra_memories').insert({ user_id: owner, category, content: trimmed });
      const { data, error: writeError } = await query.select('id,user_id,category,content,provenance,created_date,expires_at').abortSignal(signal).single();
      await ownerSession(signal);
      signal.throwIfAborted();
      if (writeError) throw writeError;
      if (!data || data.user_id !== owner || !UUID.test(data.id) || (editingId && data.id !== editingId)
        || data.category !== category || data.content !== trimmed || data.provenance !== 'user_asserted') {
        throw new Error('Memory save was not confirmed.');
      }
      setContent(''); setEditingId(null);
      await readMemory({ owner, client }, signal);
      signal.throwIfAborted();
      setNotice('Memory saved with user-asserted provenance.');
    }, { resetOnFailure: true });
  }

  async function remove(id) {
    if (!UUID.test(id || '') || ownerId !== accountId) return;
    await run(async ({ owner, client }, signal) => {
      const { data, error: deleteError } = await client.from('eyra_memories').delete().eq('user_id', owner).eq('id', id).select('id').abortSignal(signal);
      await ownerSession(signal);
      signal.throwIfAborted();
      if (deleteError || !Array.isArray(data) || data.length !== 1 || data[0].id !== id) throw new Error('Memory deletion was not confirmed.');
      setMemories(rows => rows.filter(row => row.id !== id));
      if (editingId === id) { setEditingId(null); setContent(''); }
      setNotice('Memory permanently deleted.');
    }, { resetOnFailure: true });
  }

  return (
    <section aria-labelledby="eyra-long-term-memory" className="space-y-4 rounded-xl border border-border p-4">
      <div>
        <h2 id="eyra-long-term-memory" className="font-semibold">Optional long-term EYRA memory</h2>
        <p className="mt-1 text-sm text-muted-foreground">Entries are saved only when you write them here. They are your assertions, not verified facts or scientific evidence. Active entries expire after 90 days.</p>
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
      <ul className="space-y-3">
        {ownerId === accountId && memories.map(row => (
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
