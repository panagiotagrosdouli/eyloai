import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';

const categories = ['preference', 'interest', 'goal', 'project_context', 'other'];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const buttonClass = 'min-h-11 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50';
const inputClass = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm';

function missingSchema(error) {
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(String(error?.code || ''));
}

export default function EyraMemoryManager() {
  const { user } = useAuth();
  const [ownerId, setOwnerId] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [memories, setMemories] = useState([]);
  const [category, setCategory] = useState('preference');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const ownerSession = useCallback(async () => {
    const session = await getUsableSession({ required: true, validate: true });
    if (!user?.id || session.user.id !== user.id) throw new Error('Your account changed. Reload before changing memory.');
    return { owner: session.user.id, client: requireSupabase() };
  }, [user?.id]);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { owner, client } = await ownerSession();
      const [preference, saved] = await Promise.all([
        client.from('eyra_memory_preferences').select('user_id,long_term_memory_enabled').eq('user_id', owner).maybeSingle(),
        client.from('eyra_memories').select('id,user_id,category,content,provenance,created_date,expires_at').eq('user_id', owner).order('updated_date', { ascending: false }).limit(50),
      ]);
      if (preference.error) throw preference.error;
      if (saved.error) throw saved.error;
      if (preference.data && preference.data.user_id !== owner) throw new Error('Memory settings could not be verified.');
      if (!Array.isArray(saved.data) || saved.data.some(row => row.user_id !== owner || !uuidPattern.test(row.id)
        || !categories.includes(row.category) || row.provenance !== 'user_asserted')) {
        throw new Error('Saved memory records could not be verified.');
      }
      setOwnerId(owner);
      setEnabled(preference.data?.long_term_memory_enabled === true);
      setMemories(saved.data);
    } catch (cause) {
      setOwnerId(null); setEnabled(false); setMemories([]);
      setError(missingSchema(cause) ? 'Long-term memory is not available until its database migration is deployed. Existing Notes, projects and conversation search remain available.' : (cause?.message || 'Memory could not be loaded.'));
    } finally { setBusy(false); }
  }, [ownerSession, user?.id]);

  useEffect(() => {
    setOwnerId(null); setEnabled(false); setMemories([]); setContent(''); setEditingId(null); setError(''); setNotice('');
    if (user?.id) load();
  }, [load, user?.id]);

  async function changeConsent(next) {
    setBusy(true); setError(''); setNotice('');
    try {
      const { owner, client } = await ownerSession();
      const { data, error: rpcError } = await client.rpc('set_eyra_memory_consent', { p_enabled: next });
      if (rpcError) throw rpcError;
      const receipt = Array.isArray(data) ? data[0] : data;
      if (!receipt || receipt.user_id !== owner || receipt.long_term_memory_enabled !== next) throw new Error('Consent change was not confirmed.');
      setOwnerId(owner); setEnabled(next);
      setNotice(next ? 'Long-term memory enabled. Only entries you save here can be used for personalization.' : 'Long-term memory disabled. Saved entries remain visible here until you delete them.');
    } catch (cause) { setError(missingSchema(cause) ? 'Long-term memory is not available until its database migration is deployed.' : (cause?.message || 'Consent change was not confirmed.')); }
    finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    if (!enabled || ownerId !== user?.id) { setError('Enable memory before saving an entry.'); return; }
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 2000 || !categories.includes(category)) { setError('Choose a category and enter 1–2,000 characters.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const { owner, client } = await ownerSession();
      const query = editingId
        ? client.from('eyra_memories').update({ category, content: trimmed }).eq('id', editingId).eq('user_id', owner)
        : client.from('eyra_memories').insert({ user_id: owner, category, content: trimmed });
      const { data, error: writeError } = await query.select('id,user_id,category,content,provenance,created_date,expires_at').single();
      if (writeError) throw writeError;
      if (!data || data.user_id !== owner || !uuidPattern.test(data.id) || data.category !== category
        || data.content !== trimmed || data.provenance !== 'user_asserted') throw new Error('Memory save was not confirmed.');
      setContent(''); setEditingId(null); setNotice('Memory saved with user-asserted provenance.');
      await load();
    } catch (cause) { setError(missingSchema(cause) ? 'Long-term memory is not available until its database migration is deployed.' : (cause?.message || 'Memory save was not confirmed.')); }
    finally { setBusy(false); }
  }

  async function remove(id) {
    if (!uuidPattern.test(id || '') || ownerId !== user?.id) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { owner, client } = await ownerSession();
      const { data, error: deleteError } = await client.from('eyra_memories').delete().eq('user_id', owner).eq('id', id).select('id');
      if (deleteError || !Array.isArray(data) || data.length !== 1 || data[0].id !== id) throw new Error('Memory deletion was not confirmed.');
      setMemories(rows => rows.filter(row => row.id !== id));
      if (editingId === id) { setEditingId(null); setContent(''); }
      setNotice('Memory permanently deleted.');
    } catch (cause) { setError(cause?.message || 'Memory deletion was not confirmed.'); }
    finally { setBusy(false); }
  }

  function beginEdit(row) { setEditingId(row.id); setCategory(row.category); setContent(row.content); setError(''); }

  return (
    <section aria-labelledby="eyra-long-term-memory" className="space-y-4 rounded-xl border border-border p-4">
      <div>
        <h2 id="eyra-long-term-memory" className="font-semibold">Optional long-term EYRA memory</h2>
        <p className="mt-1 text-sm text-muted-foreground">Entries are saved only when you write them here. They express your own preferences or context; they are not verified facts or scientific evidence. Active entries expire after 90 days.</p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={enabled} disabled={busy || ownerId !== user?.id} onChange={event => changeConsent(event.target.checked)} />
        Allow EYRA to retrieve these saved entries when relevant
      </label>
      <button type="button" className={buttonClass} disabled={busy || !user?.id} onClick={load}>Reload memory</button>
      <form className="space-y-3" onSubmit={save}>
        <label className="block text-sm">Category
          <select className={inputClass} value={category} onChange={event => setCategory(event.target.value)} disabled={busy}>
            {categories.map(value => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
          </select>
        </label>
        <label className="block text-sm">Memory entry
          <textarea className={`${inputClass} min-h-24 py-3`} value={content} maxLength={2000} onChange={event => setContent(event.target.value)} disabled={busy || !enabled || ownerId !== user?.id} placeholder="For example: I prefer Greek explanations and concise study plans." />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={buttonClass} type="submit" disabled={busy || !enabled || ownerId !== user?.id}>{editingId ? 'Save changes' : 'Save memory'}</button>
          {editingId && <button className={buttonClass} type="button" disabled={busy} onClick={() => { setEditingId(null); setContent(''); }}>Cancel edit</button>}
        </div>
      </form>
      <ul className="space-y-3">
        {ownerId === user?.id && memories.map(row => (
          <li key={row.id} className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">{row.category.replace('_', ' ')} · user assertion · expires {new Date(row.expires_at).toLocaleDateString()}</p>
            <p className="whitespace-pre-wrap text-sm">{row.content}</p>
            <div className="flex gap-2">
              <button type="button" className={buttonClass} disabled={busy} onClick={() => beginEdit(row)}>Edit</button>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => remove(row.id)}>Delete permanently</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
