import { useCallback, useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { searchWorkspaceSource } from '@/services/universal-search';
import {
  groupUniversalResults, mergeServerResults, searchUniversalRecords, UNIVERSAL_SEARCH_PAGE_SIZE, UNIVERSAL_SEARCH_SOURCES, UNIVERSAL_SEARCH_TYPES,
} from '@/lib/universal-search-domain.mjs';

const MAX_QUERY = 200;
// Two searches that open together share one read; a later one reads again, so
// records saved in between are found.
const reading = new Map();

function readOwnerRecords(ownerId) {
  if (reading.has(ownerId)) return reading.get(ownerId);
  const available = UNIVERSAL_SEARCH_TYPES.filter(config => config.repository && typeof base44.entities?.[config.repository]?.list === 'function');
  const request = Promise.allSettled(available.map(config => base44.entities[config.repository].list('-updated_date', 200, ownerId))).then(settled => ({
    records: settled.flatMap((result, index) => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value.map(record => ({ record, config: available[index] })) : []),
    failed: available.filter((config, index) => settled[index].status === 'rejected').map(config => config.type),
  })).finally(() => reading.delete(ownerId));
  reading.set(ownerId, request);
  return request;
}

/**
 * The newest 200 records of each kind answer while typing. The server search
 * adds older records, files, tasks and lessons, a page at a time. Nothing is
 * read while `enabled` is false.
 */
export default function useUniversalSearch(initialQuery = '', { enabled = true } = {}) {
  const { user, status } = useAuth();
  const ownerId = enabled && status === 'authenticated' ? user?.id || '' : '';
  const [query, setQuery] = useState(initialQuery || '');
  const [term, setTerm] = useState((initialQuery || '').trim());
  const [local, setLocal] = useState({ ownerId: '', records: [], failed: [] });
  const [server, setServer] = useState({ key: '', pages: {}, failed: [] });
  const [attempt, setAttempt] = useState(0);
  const key = `${ownerId}:${term}:${attempt}`;
  const searchable = Boolean(ownerId) && term.length >= 2 && term.length <= MAX_QUERY;

  useEffect(() => { setQuery(initialQuery || ''); }, [initialQuery]);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!ownerId) return undefined;
    let active = true;
    void readOwnerRecords(ownerId).then(next => { if (active) setLocal({ ownerId, ...next }); });
    return () => { active = false; };
  }, [ownerId, attempt]);

  useEffect(() => {
    if (!searchable) return undefined;
    const controller = new AbortController();
    void Promise.allSettled(UNIVERSAL_SEARCH_SOURCES.map(source => searchWorkspaceSource({
      ownerId, source, query: term, page: 1, pageSize: UNIVERSAL_SEARCH_PAGE_SIZE, signal: controller.signal,
    }))).then(settled => {
      if (controller.signal.aborted) return;
      setServer({
        key,
        pages: Object.fromEntries(settled.flatMap((result, index) => result.status === 'fulfilled' ? [[UNIVERSAL_SEARCH_SOURCES[index], result.value]] : [])),
        failed: UNIVERSAL_SEARCH_SOURCES.filter((source, index) => settled[index].status === 'rejected'),
      });
    });
    return () => controller.abort();
  }, [searchable, ownerId, term, key]);

  const records = useMemo(() => local.ownerId === ownerId ? local.records : [], [local, ownerId]);
  const answered = server.key === key;
  const pages = useMemo(() => answered ? server.pages : {}, [answered, server]);
  const results = useMemo(() => searchable ? mergeServerResults(searchUniversalRecords(records, term), pages) : [], [searchable, records, term, pages]);
  const groups = useMemo(() => groupUniversalResults(results).map(group => {
    const page = pages[group.source];
    return { ...group, count: Math.max(group.count, page?.total || 0), more: Boolean(page && page.page < page.pages) };
  }), [results, pages]);
  const allGroups = useMemo(() => UNIVERSAL_SEARCH_TYPES.map(config => ({
    ...config, count: records.filter(item => item.config.type === config.type).length, results: [],
  })).filter(group => group.count > 0), [records]);

  const loadMore = useCallback(async source => {
    const current = pages[source];
    if (!current || current.page >= current.pages) return;
    const next = await searchWorkspaceSource({ ownerId, source, query: term, page: current.page + 1, pageSize: UNIVERSAL_SEARCH_PAGE_SIZE });
    setServer(state => state.key === key && state.pages[source]?.page === current.page
      ? { ...state, pages: { ...state.pages, [source]: { ...next, items: [...current.items, ...next.items] } } } : state);
  }, [pages, ownerId, term, key]);

  // A kind is missing only when neither the server nor the recent records answered for it.
  const failed = useMemo(() => {
    const lost = new Set(local.ownerId === ownerId ? local.failed : []);
    return UNIVERSAL_SEARCH_TYPES.filter(config => config.source
      ? answered && server.failed.includes(config.source)
      : lost.has(config.type)).map(config => config.label);
  }, [local, ownerId, answered, server]);

  return {
    query, setQuery: useCallback(next => setQuery(String(next ?? '').slice(0, MAX_QUERY)), []), results, groups, allGroups, failed, loadMore,
    loading: Boolean(ownerId) && (local.ownerId !== ownerId || (query.trim().length >= 2 && (term !== query.trim() || (searchable && !answered)))),
    retry: useCallback(() => setAttempt(value => value + 1), []),
  };
}
