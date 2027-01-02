import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { groupUniversalResults, searchUniversalRecords, UNIVERSAL_SEARCH_TYPES } from '@/lib/universal-search-domain.mjs';

const cache = new Map();
const listeners = new Set();

async function loadOwnerRecords(ownerId) {
  const available = UNIVERSAL_SEARCH_TYPES.filter(config => typeof base44.entities?.[config.repository]?.list === 'function');
  const settled = await Promise.allSettled(available.map(config => (
    base44.entities[config.repository].list('-updated_date', 200, ownerId)
  )));
  const records = [];
  settled.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const config = available[index];
    (Array.isArray(result.value) ? result.value : []).forEach(record => records.push({ record, config }));
  });
  return { records, failed: settled.filter(result => result.status === 'rejected').length };
}

function loadOnce(ownerId) {
  if (!ownerId) return Promise.resolve({ records: [], failed: 0 });
  if (!cache.has(ownerId)) cache.set(ownerId, loadOwnerRecords(ownerId));
  return cache.get(ownerId);
}

export function clearUniversalSearchCache(ownerId) {
  if (ownerId) cache.delete(ownerId);
  else cache.clear();
}

export function publishUniversalSearchRecord({ ownerId, type, record }) {
  if (!ownerId || !record) return;
  listeners.forEach(listener => listener({ ownerId, type, record }));
}

export default function useUniversalSearch(initialQuery = '', options = {}) {
  const { user, status } = useAuth();
  const ownerId = user?.id || '';
  const enabled = options.enabled !== false;
  const [query, setQuery] = useState(initialQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery || '');
  const [state, setState] = useState({ records: [], failed: 0, loading: Boolean(ownerId && enabled), error: null });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    setQuery(initialQuery || '');
  }, [initialQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!enabled) {
      setState(current => ({ ...current, loading: false, error: null }));
      return undefined;
    }
    if (status !== 'authenticated' || !ownerId) {
      setState({ records: [], failed: 0, loading: false, error: null });
      return undefined;
    }
    let active = true;
    setState(current => ({ ...current, loading: true, error: null }));
    loadOnce(ownerId).then(next => {
      if (active && mounted.current) setState({ ...next, loading: false, error: null });
    }).catch(error => {
      if (active && mounted.current) setState(current => ({ ...current, loading: false, error }));
    });
    return () => { active = false; };
  }, [enabled, ownerId, status]);

  useEffect(() => {
    const listener = event => {
      const { ownerId: recordOwner, type, record } = event.detail || {};
      if (recordOwner !== ownerId || !record) return;
      const config = UNIVERSAL_SEARCH_TYPES.find(item => item.type === type);
      if (!config) return;
      setState(current => {
        const key = String(record.id || '');
        const nextRecords = current.records.some(item => String(item.record?.id || '') === key && item.config.type === type)
          ? current.records.map(item => String(item.record?.id || '') === key && item.config.type === type ? { record, config } : item)
          : [...current.records, { record, config }];
        return { ...current, records: nextRecords };
      });
    };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [ownerId]);

  const results = useMemo(() => searchUniversalRecords(state.records, debouncedQuery), [state.records, debouncedQuery]);
  const groups = useMemo(() => groupUniversalResults(results), [results]);
  const allGroups = useMemo(() => UNIVERSAL_SEARCH_TYPES.map(config => ({
    ...config,
    count: state.records.filter(item => item.config.type === config.type).length,
    results: [],
  })).filter(group => group.count > 0), [state.records]);
  const counts = useMemo(() => Object.fromEntries(groups.map(group => [group.type, group.count])), [groups]);
  const search = useCallback(next => setQuery(next ?? ''), []);

  return {
    query,
    setQuery: search,
    debouncedQuery,
    records: state.records,
    results,
    groups,
    allGroups,
    counts,
    loading: state.loading,
    ready: !state.loading,
    failed: state.failed,
    error: state.error,
    refresh: () => { clearUniversalSearchCache(ownerId); setState(current => ({ ...current, loading: true })); loadOnce(ownerId).then(next => setState({ ...next, loading: false, error: null })); },
  };
}

