import { searchAllPapersWithStatus, searchOpenAlexAuthors, searchOpenAlexInstitutions } from '@/lib/eyra-api';
import { supabaseEntities } from '@/services/supabase-entities';
import { searchFundingOpportunities } from '@/lib/funding-api';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import { readAccountMonitoringNotificationPreferences } from '@/lib/notification-preferences.js';
import { readPendingMonitoringNotificationPreferences } from '@/lib/notification-preferences.mjs';
import { getUsableSession } from '@/lib/supabaseClient';
import { RADAR_OWNER_KEY, isRadarCacheOwner } from '@/lib/auth/privateRadarCache.mjs';
import { safeMonitoringSourceUrl, selectHighPriorityNotificationSuppressions, selectMissingHighPriorityNotifications, selectNewMonitoringDiscoveries } from '@/lib/monitoring-records.mjs';
import {
  enqueueMonitoringWrite, flushMonitoringWrites, nextMonitoringRetryAt, pendingMonitoringWrites,
  overlayPendingMonitoringWrites, monitoringOutboxStatus,
} from '@/lib/monitoring-outbox.mjs';
import { createMonitoringRetryScheduler } from '@/lib/monitoring-retry.mjs';
import { summarizeScholarlyWatchlist, summarizeFundingWatchlist, watchlistCheckPatch } from '@/lib/monitoring-source-summary.mjs';
import { isCurrentActiveWatchlist } from '@/lib/monitoring-watchlist-guard.mjs';

const KEYS = { watchlists: 'eylo_watchlists_v1', discoveries: 'eylo_monitoring_discoveries_v1', notifications: 'eylo_notifications_v1' };
const EVENT = 'eylo:monitoring-updated';

const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
const write = (key, value) => { localStorage.setItem(key, JSON.stringify(value)); window.dispatchEvent(new CustomEvent(EVENT)); return value; };
const id = () => globalThis.crypto.randomUUID();
const hydrationPromises = new Map();
let persistenceQueue = Promise.resolve();
const queueFailures = new Set();

const repositories = {
  watchlists: supabaseEntities.Watchlist,
  discoveries: supabaseEntities.MonitoringDiscovery,
  notifications: supabaseEntities.Notification,
};

function notify() { window.dispatchEvent(new CustomEvent(EVENT)); }

function flushPendingWrites(ownerId) {
  const task = persistenceQueue.catch(() => {}).then(async () => {
    const result = await flushMonitoringWrites({
      storage: localStorage, ownerId, repositories,
      isOwner: candidate => isRadarCacheOwner(localStorage, candidate),
    });
    const retryAt = nextMonitoringRetryAt(localStorage, ownerId);
    if (retryAt === null) monitoringRetryScheduler.cancel(ownerId);
    else monitoringRetryScheduler.schedule(ownerId, retryAt);
    notify();
    return result;
  });
  persistenceQueue = task.then(() => undefined, () => undefined);
  return task;
}

const monitoringRetryScheduler = createMonitoringRetryScheduler({
  setTimer: (callback, delay) => setTimeout(callback, delay),
  clearTimer: timer => clearTimeout(timer),
  flush: ownerId => flushPendingWrites(ownerId),
  isOwner: ownerId => isRadarCacheOwner(localStorage, ownerId),
});

function enqueueWrite(bucket, itemId, operation, values = {}) {
  const ownerId = localStorage.getItem(RADAR_OWNER_KEY);
  if (!ownerId || !isRadarCacheOwner(localStorage, ownerId)) return;
  try {
    enqueueMonitoringWrite(localStorage, {
      operationId: id(), ownerId, operation, bucket, itemId, ...values,
    });
    notify();
    void flushPendingWrites(ownerId).catch(() => {
      queueFailures.add(ownerId);
      notify();
    });
  } catch {
    queueFailures.add(ownerId);
    notify();
  }
}

async function hydrateFromSupabase(expectedOwnerId) {
  try {
    const initialSession = await getUsableSession({ required: true, validate: true });
    const ownerId = initialSession.user.id;
    if (ownerId !== expectedOwnerId || !notificationCacheMatchesOwner(ownerId)) return;
    await flushPendingWrites(ownerId);
    const [watchlists, discoveries, notifications] = await Promise.all([
      repositories.watchlists.list('-updated_date', 100, ownerId),
      repositories.discoveries.list('-created_date', 300, ownerId),
      repositories.notifications.list('-created_date', 100, ownerId),
    ]);
    // An earlier account may have signed out during the asynchronous reads.
    const currentSession = await getUsableSession({ required: true, validate: true });
    if (currentSession.user.id !== ownerId || !isRadarCacheOwner(localStorage, ownerId)) return;
    const merged = overlayPendingMonitoringWrites({ watchlists, discoveries, notifications }, localStorage, ownerId);
    localStorage.setItem(KEYS.watchlists, JSON.stringify(merged.watchlists));
    localStorage.setItem(KEYS.discoveries, JSON.stringify(merged.discoveries));
    localStorage.setItem(KEYS.notifications, JSON.stringify(merged.notifications));
    notify();
  } catch (error) {
    // The local cache remains usable while a new Supabase migration is being
    // applied or when the user is temporarily offline.
    console.warn('[monitoring] Supabase sync unavailable; using local cache.', error?.message || error);
  }
}

function hydrate(expectedOwnerId = null) {
  let ownerId;
  try { ownerId = expectedOwnerId || localStorage.getItem(RADAR_OWNER_KEY); } catch { return Promise.resolve(); }
  if (!notificationCacheMatchesOwner(ownerId)) return Promise.resolve();
  if (!hydrationPromises.has(ownerId)) {
    const task = hydrateFromSupabase(ownerId).finally(() => { if (hydrationPromises.get(ownerId) === task) hydrationPromises.delete(ownerId); });
    hydrationPromises.set(ownerId, task);
  }
  return hydrationPromises.get(ownerId);
}

function persistCreate(bucket, itemId, payload) { enqueueWrite(bucket, itemId, 'create', { payload }); }

function persistUpdate(bucket, itemId, patch) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(itemId))) return;
  enqueueWrite(bucket, itemId, 'update', { patch });
}

function persistDelete(bucket, itemId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(itemId))) return;
  enqueueWrite(bucket, itemId, 'delete');
}

function notificationCacheMatchesOwner(ownerId) {
  try { return isRadarCacheOwner(localStorage, ownerId); } catch { return false; }
}

export const monitoringStore = {
  watchlists: () => read(KEYS.watchlists),
  discoveries: () => read(KEYS.discoveries),
  notifications: () => read(KEYS.notifications),
  hydrate,
  syncStatus() {
    let ownerId;
    try {
      ownerId = localStorage.getItem(RADAR_OWNER_KEY);
    } catch {
      return { pending: 0, failed: true, remoteFailed: false, localQueueFailed: true, localStorageAvailable: false };
    }
    if (!ownerId) {
      return { pending: 0, failed: false, remoteFailed: false, localQueueFailed: false, localStorageAvailable: true };
    }
    const outbox = monitoringOutboxStatus(localStorage, ownerId);
    const localQueueFailed = queueFailures.has(ownerId) || !outbox.available;
    const remoteFailed = outbox.remoteFailed;
    return {
      pending: outbox.pending,
      failed: localQueueFailed || remoteFailed,
      remoteFailed,
      localQueueFailed,
      localStorageAvailable: outbox.available,
    };
  },
  subscribe(callback, expectedOwnerId = null) { window.addEventListener(EVENT, callback); void hydrate(expectedOwnerId); return () => window.removeEventListener(EVENT, callback); },
  addWatchlist(input) {
    const item = { id: id(), type: input.type || 'topic', query: input.query.trim(), active: true, createdAt: new Date().toISOString(), lastCheckedAt: null };
    const result = write(KEYS.watchlists, [item, ...read(KEYS.watchlists)]);
    const { id: _id, ...payload } = item; persistCreate('watchlists', item.id, payload); return result;
  },
  updateWatchlist(itemId, patch) { persistUpdate('watchlists', itemId, patch); return write(KEYS.watchlists, read(KEYS.watchlists).map(item => item.id === itemId ? { ...item, ...patch } : item)); },
  deleteWatchlist(itemId) { persistDelete('watchlists', itemId); return write(KEYS.watchlists, read(KEYS.watchlists).filter(item => item.id !== itemId)); },
  updateDiscovery(itemId, patch) { persistUpdate('discoveries', itemId, patch); return write(KEYS.discoveries, read(KEYS.discoveries).map(item => item.id === itemId ? { ...item, ...patch } : item)); },
  markNotification(itemId, patch, expectedOwnerId = null) {
    if (expectedOwnerId && !notificationCacheMatchesOwner(expectedOwnerId)) return [];
    const items = read(KEYS.notifications);
    const current = items.find(item => item.id === itemId);
    if (!current || Object.entries(patch).every(([key, value]) => current[key] === value)) return items;
    persistUpdate('notifications', itemId, patch);
    return write(KEYS.notifications, items.map(item => item.id === itemId ? { ...item, ...patch } : item));
  },
  markAllRead(expectedOwnerId = null) {
    if (expectedOwnerId && !notificationCacheMatchesOwner(expectedOwnerId)) return [];
    const items = read(KEYS.notifications);
    const unread = items.filter(item => !item.dismissed && !item.read);
    if (!unread.length) return items;
    unread.forEach(item => persistUpdate('notifications', item.id, { read: true }));
    return write(KEYS.notifications, items.map(item => !item.dismissed && !item.read ? { ...item, read: true } : item));
  },
};

function signalStrength(entity, kind) {
  if (kind === 'opportunity') {
    const completeness = [entity.source_url, entity.agency, entity.deadline, entity.description].filter(Boolean).length;
    const score = Math.min(96, 42 + completeness * 10 + (entity.is_new ? 8 : 0) + (entity.is_expiring ? 6 : 0));
    return { score, label: score >= 75 ? 'HIGH' : score >= 55 ? 'MEDIUM' : 'LOW' };
  }
  if (kind === 'paper') {
    const citations = entity.cited_by_count || 0;
    const age = entity.year ? new Date().getFullYear() - entity.year : 20;
    const score = Math.min(98, 45 + Math.min(35, Math.log10(citations + 1) * 15) + Math.max(0, 18 - age * 2));
    return { score: Math.round(score), label: score >= 75 ? 'HIGH' : score >= 55 ? 'MEDIUM' : 'LOW' };
  }
  const signal = kind === 'researcher' ? (entity.citation_count || 0) + (entity.works_count || 0) : entity.works_count || 0;
  const score = Math.min(95, 45 + Math.log10(signal + 1) * 14);
  return { score: Math.round(score), label: score >= 75 ? 'HIGH' : score >= 55 ? 'MEDIUM' : 'LOW' };
}

function normalize(entity, kind, watchlist) {
  const conf = signalStrength(entity, kind);
  const priority = conf.score >= 80 ? 'HIGH' : conf.score >= 60 ? 'MEDIUM' : 'LOW';
  return {
    id: id(), externalId: entity.id, watchlistId: watchlist.id, watchQuery: watchlist.query,
    type: kind, title: entity.title || entity.name, description: entity.summary || entity.description || entity.research_areas || `${entity.type || 'Research institution'} in ${entity.country || 'an international network'}`,
    source: kind === 'opportunity' ? entity.source : kind === 'paper' ? entity.source : 'OpenAlex',
    sourceUrl: safeMonitoringSourceUrl(entity.source_url || entity.url || entity.profile_url),
    authors: entity.authors, institution: entity.institution, year: entity.year,
    agency: entity.agency, deadline: entity.deadline, amount: entity.amount,
    priority: kind === 'opportunity' ? (entity.is_expiring ? 'HIGH' : 'MEDIUM') : priority,
    confidence: conf.label, confidenceScore: conf.score,
    priorityReason: kind === 'opportunity'
      ? (entity.is_expiring ? 'Official deadline is within 60 days' : 'Official record matched this funding watchlist')
      : priority === 'HIGH' ? 'Strong evidence and research-impact signals' : 'Relevant to this watchlist query',
    evidence: kind === 'opportunity'
      ? `${entity.agency || 'Official agency'} · deadline ${entity.deadline || 'not supplied'} · ${entity.source_id || entity.id}`
      : kind === 'paper' ? `${entity.cited_by_count || 0} citations · ${entity.year || 'year unavailable'}` : `${entity.works_count || 0} works`,
    recommendedAction: kind === 'opportunity'
      ? 'Open the official record, verify eligibility, and decide whether to save it.'
      : kind === 'paper' ? 'Review the source and save it to your research library.' : kind === 'researcher' ? 'Review the profile and assess collaboration fit.' : 'Explore the institution and relevant research groups.',
    detectedAt: new Date().toISOString(), dismissed: false, saved: false,
  };
}

function pushBrowserNotifications(items) {
  if (!items.length || !loadPreferences().notifications_browser) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  items.slice(0, 3).forEach(item => {
    const notification = new Notification(item.title, {
      body: item.description,
      tag: `eylo-${item.discoveryId}`,
      icon: `${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`,
    });
    notification.onclick = () => {
      window.focus();
      window.location.assign('/notifications');
    };
  });
}

export async function runWatchlist(watchlist) {
  const ownerId = localStorage.getItem(RADAR_OWNER_KEY);
  if (!ownerId) throw new Error('Sign in before checking a private research watchlist.');
  const requested = { id: watchlist?.id, query: watchlist?.query, type: watchlist?.type };
  const requireCurrent = () => {
    if (!isRadarCacheOwner(localStorage, ownerId)) {
      throw new Error('Watchlist check was canceled because the signed-in account changed.');
    }
    if (!isCurrentActiveWatchlist(read(KEYS.watchlists), requested)) {
      throw Object.assign(new Error('Watchlist check was canceled because the watchlist changed or is no longer active.'), { code: 'WATCHLIST_CHANGED' });
    }
  };
  requireCurrent();
  let candidates;
  let failedSources = 0;

  if (requested.type === 'funding program') {
    const fundingResult = summarizeFundingWatchlist(await searchFundingOpportunities(requested.query, 12, {}, ownerId));
    failedSources = fundingResult.failedSources;
    candidates = fundingResult.items.map(item => normalize(item, 'opportunity', requested));
  } else {
    const results = await Promise.allSettled([
      searchAllPapersWithStatus(requested.query),
      searchOpenAlexAuthors(requested.query, 6, { throwOnError: true, publicationFallback: false }),
      searchOpenAlexInstitutions(requested.query, 4, { throwOnError: true }),
    ]);
    const summary = summarizeScholarlyWatchlist(results);
    failedSources = summary.failedSources;
    candidates = [
      ...summary.papers.map(x => normalize(x, 'paper', requested)),
      ...summary.researchers.map(x => normalize(x, 'researcher', requested)),
      ...summary.institutions.map(x => normalize(x, 'institution', requested)),
    ];
  }
  requireCurrent();
  let notificationPreferences = loadPreferences().notifications_by_type;
  const pendingNotificationPreferences = readPendingMonitoringNotificationPreferences(localStorage, ownerId);
  if (pendingNotificationPreferences) notificationPreferences = pendingNotificationPreferences;
  let preferencesOwnerVerified = false;
  try {
    const accountPreferences = await readAccountMonitoringNotificationPreferences();
    if (accountPreferences.userId !== ownerId) {
      throw Object.assign(new Error('The signed-in account changed during the watchlist check.'), { code: 'ENTITY_OWNER_CHANGED' });
    }
    requireCurrent();
    preferencesOwnerVerified = true;
    if (!pendingNotificationPreferences && accountPreferences.hasPreferences) {
      notificationPreferences = accountPreferences.preferences;
      savePreferences({ notifications_by_type: notificationPreferences });
    }
  } catch (error) {
    if (error?.code === 'WATCHLIST_CHANGED') throw error;
    if (error?.code === 'ENTITY_OWNER_CHANGED') {
      throw new Error('Watchlist check was canceled because the signed-in account changed.');
    }
    // Keep device preferences available for offline scans; account sync is handled in Settings.
  }
  requireCurrent();
  if (!preferencesOwnerVerified) {
    const currentSession = await getUsableSession({ required: true, validate: true });
    if (currentSession.user.id !== ownerId) {
      throw new Error('Watchlist check was canceled because the signed-in account changed.');
    }
  }
  // Recheck after the final awaited session/preferences operation, then compute
  // deduplication from the latest local cache rather than an earlier snapshot.
  requireCurrent();
  const existing = read(KEYS.discoveries);
  const fresh = selectNewMonitoringDiscoveries(candidates, existing);
  const disabledTypes = Object.entries(notificationPreferences || {})
    .filter(([, enabled]) => enabled === false).map(([type]) => type);
  const currentNotifications = read(KEYS.notifications);
  const pendingWrites = pendingMonitoringWrites(localStorage, ownerId);
  const suppressedIds = new Set(selectHighPriorityNotificationSuppressions(
    [...fresh, ...existing], currentNotifications, pendingWrites, disabledTypes,
  ));
  fresh.forEach(item => {
    if (suppressedIds.has(item.id)) item.notificationSuppressed = true;
    else if (item.priority === 'HIGH' && !item.notificationId) item.notificationId = id();
  });
  const discoveries = [...fresh, ...existing].map(item => (
    suppressedIds.has(item.id) ? { ...item, notificationSuppressed: true } : item
  ));
  write(KEYS.discoveries, discoveries.slice(0, 300));
  fresh.forEach(item => { const { id: temporaryId, ...payload } = item; persistCreate('discoveries', temporaryId, payload); });
  existing.filter(item => suppressedIds.has(item.id)).forEach(item => {
    monitoringStore.updateDiscovery(item.id, { notificationSuppressed: true });
  });
  const notifications = selectMissingHighPriorityNotifications(
    discoveries, currentNotifications, pendingWrites,
  );
  write(KEYS.notifications, [...notifications, ...currentNotifications].slice(0, 100));
  pushBrowserNotifications(notifications);
  notifications.forEach(item => { const { id: temporaryId, ...payload } = item; persistCreate('notifications', temporaryId, payload); });
  monitoringStore.updateWatchlist(requested.id, watchlistCheckPatch(failedSources, candidates.length, new Date().toISOString()));
  return { discovered: fresh.length, notifications: notifications.length, failedSources };
}

export async function runAllWatchlists() {
  const ownerId = localStorage.getItem(RADAR_OWNER_KEY);
  if (!ownerId || !isRadarCacheOwner(localStorage, ownerId)) throw new Error('Sign in before checking watchlists.');
  const active = monitoringStore.watchlists().filter(item => item.active);
  const summary = { discovered: 0, notifications: 0, failedSources: 0, failedWatchlists: 0 };
  // Serialize scans in this batch so each sees discoveries written by the preceding scan.
  for (const item of active) {
    if (!isRadarCacheOwner(localStorage, ownerId)) throw new Error('Watchlist check was canceled because the signed-in account changed.');
    if (!isCurrentActiveWatchlist(monitoringStore.watchlists(), item)) continue;
    try {
      const result = await runWatchlist(item);
      summary.discovered += result.discovered;
      summary.notifications += result.notifications;
      summary.failedSources += result.failedSources;
    } catch (error) {
      if (!isRadarCacheOwner(localStorage, ownerId)) throw new Error('Watchlist check was canceled because the signed-in account changed.');
      if (error?.code === 'WATCHLIST_CHANGED') continue;
      summary.failedWatchlists++;
      if (isCurrentActiveWatchlist(monitoringStore.watchlists(), item)) {
        monitoringStore.updateWatchlist(item.id, { lastCheckStatus: 'failed', lastCheckAttemptAt: new Date().toISOString() });
      }
    }
  }
  return summary;
}
