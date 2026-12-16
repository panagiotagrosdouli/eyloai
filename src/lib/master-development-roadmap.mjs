export const MASTER_DEVELOPMENT_ROADMAP = Object.freeze([
  {
    id: 'research-data-lab',
    title: 'Research Data Lab',
    items: [
      { id: 'dunn-holm', label: 'Dunn post-hoc tests and Holm correction' },
      { id: 'regression', label: 'Linear and multiple regression' },
      { id: 'assumptions', label: 'Assumption tests' },
      { id: 'scientific-verification', label: 'Scientific verification of calculations' },
      { id: 'reproducible-analyses', label: 'Reproducible analyses and exports' },
    ],
  },
  {
    id: 'eyra-ai',
    title: 'EYRA AI',
    items: [
      { id: 'memory-context', label: 'Memory and context management' },
      { id: 'reasoning-tasks', label: 'Reasoning and multi-step tasks' },
      { id: 'tool-calling', label: 'Tool calling' },
      { id: 'citation-verification', label: 'Citation verification' },
      { id: 'user-isolation', label: 'User data isolation' },
    ],
  },
  {
    id: 'products',
    title: 'EYLO’s 77 products',
    items: [
      { id: 'audit-77', label: 'Audit all 77 products' },
      { id: 'pending-features', label: 'Complete pending features' },
      { id: 'product-integrations', label: 'Connect products' },
      { id: 'storage-sync', label: 'Review storage and synchronization' },
      { id: 'product-e2e', label: 'End-to-end tests for every product' },
    ],
  },
  {
    id: 'ui-ux',
    title: 'UI/UX',
    items: [
      { id: 'design-system', label: 'Unify the design system' },
      { id: 'responsive', label: 'Responsive desktop, tablet and mobile layouts' },
      { id: 'wcag-aa', label: 'WCAG 2.2 AA accessibility' },
      { id: 'ui-states', label: 'Loading, error and empty states' },
      { id: 'performance', label: 'Performance optimization' },
    ],
  },
  {
    id: 'security',
    title: 'Security',
    items: [
      { id: 'authz', label: 'Authentication and authorization' },
      { id: 'supabase-rls', label: 'Supabase RLS policies' },
      { id: 'cross-account', label: 'Cross-account isolation tests' },
      { id: 'api-security', label: 'API security and rate limiting' },
      { id: 'privacy-deletion', label: 'Data privacy and account deletion' },
    ],
  },
  {
    id: 'production',
    title: 'Production',
    items: [
      { id: 'ci-cd', label: 'CI/CD and reviewed merges' },
      { id: 'staging', label: 'Verify staging' },
      { id: 'vercel', label: 'Verify Vercel deployment' },
      { id: 'hosted-e2e', label: 'Hosted end-to-end acceptance' },
      { id: 'production-readiness', label: 'Final production readiness review' },
    ],
  },
]);

export const MASTER_ROADMAP_ITEM_IDS = Object.freeze(
  MASTER_DEVELOPMENT_ROADMAP.flatMap(category => category.items.map(item => item.id)),
);
export const MASTER_ROADMAP_TOTAL = MASTER_ROADMAP_ITEM_IDS.length;
export const MASTER_ROADMAP_STORAGE_VERSION = 1;

export function masterRoadmapStorageKey(userId) {
  return typeof userId === 'string' && userId.trim()
    ? `eylo.master-roadmap.v${MASTER_ROADMAP_STORAGE_VERSION}:${userId.trim()}`
    : null;
}

export function normalizeMasterRoadmapProgress(value) {
  const completed = value?.version === MASTER_ROADMAP_STORAGE_VERSION && Array.isArray(value.completedItemIds)
    ? value.completedItemIds.filter(id => typeof id === 'string' && MASTER_ROADMAP_ITEM_IDS.includes(id))
    : [];
  return [...new Set(completed)];
}

export function readMasterRoadmapProgress(storage, userId) {
  const key = masterRoadmapStorageKey(userId);
  if (!key || !storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(key);
    return raw ? normalizeMasterRoadmapProgress(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function writeMasterRoadmapProgress(storage, userId, completedItemIds) {
  const key = masterRoadmapStorageKey(userId);
  if (!key || !storage || typeof storage.setItem !== 'function') return false;
  const completed = normalizeMasterRoadmapProgress({ version: MASTER_ROADMAP_STORAGE_VERSION, completedItemIds });
  try {
    storage.setItem(key, JSON.stringify({ version: MASTER_ROADMAP_STORAGE_VERSION, completedItemIds: completed }));
    return true;
  } catch {
    return false;
  }
}
