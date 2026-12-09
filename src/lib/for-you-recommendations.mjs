import { researchPaperIdentity, saveScholarlyPaper } from './research-gap-literature-save.mjs';

const MAX_QUERIES = 4;
const MAX_QUERY_LENGTH = 120;
const MAX_ITEMS = 12;

function normalizedText(value, limit = MAX_QUERY_LENGTH) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}

function paperKey(paper) {
  const identity = researchPaperIdentity(paper);
  if (identity.doi) return `doi:${identity.doi}`;
  if (identity.sourceId) return `source:${identity.sourceId.toLowerCase()}`;
  const title = normalizedText(paper?.title, 400).toLocaleLowerCase();
  return title ? `title:${title}:${paper?.year || ''}` : '';
}

export function deriveForYouQueries(profile) {
  const queries = [];
  const seen = new Set();
  const addQuery = (candidate) => {
    const query = normalizedText(candidate);
    const key = query.toLocaleLowerCase();
    if (query.length < 3 || !key || seen.has(key) || queries.length >= MAX_QUERIES) return;
    seen.add(key);
    queries.push(query);
  };
  const interests = Array.isArray(profile?.user?.research_interests)
    ? profile.user.research_interests
    : String(profile?.user?.research_interests || '').split(/[;,|\n]+/);
  for (const interest of interests) addQuery(interest);

  const projects = Array.isArray(profile?.activeProjects) ? profile.activeProjects : [];
  for (const project of projects.slice(0, MAX_QUERIES)) {
    const title = normalizedText(project?.title, 80);
    const goal = normalizedText(project?.goal || project?.description, 80);
    const query = normalizedText([title, goal].filter(Boolean).join(' '));
    addQuery(query);
  }
  return queries;
}

export function dedupeForYouPapers(batches, limit = MAX_ITEMS) {
  const items = [];
  const seen = new Set();
  for (const batch of batches || []) {
    for (const paper of Array.isArray(batch) ? batch : []) {
      const key = paperKey(paper);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      items.push(paper);
      if (items.length >= limit) return items;
    }
  }
  return items;
}

/** @param {unknown} profile @param {{ search?: (query: string, options: { limit: number, sort: string, signal?: AbortSignal }) => Promise<unknown>, signal?: AbortSignal }} options */
export async function loadForYouRecommendations(profile, { search, signal } = {}) {
  if (typeof search !== 'function') throw new TypeError('A scholarly search function is required.');
  const queries = deriveForYouQueries(profile);
  if (!queries.length) return { items: [], queryCount: 0, failedCount: 0 };

  const results = await Promise.allSettled(queries.map(query => search(query, { limit: 5, sort: 'recent', signal })));
  if (signal?.aborted) return { items: [], queryCount: queries.length, failedCount: 0, aborted: true };
  const batches = results.map(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : []);
  return {
    items: dedupeForYouPapers(batches),
    queryCount: queries.length,
    failedCount: results.filter(result => result.status === 'rejected').length,
  };
}

export async function saveForYouRecommendation({ entities, paper, expectedOwnerId }) {
  if (typeof expectedOwnerId !== 'string' || !expectedOwnerId.trim()) {
    throw new Error('Sign in before saving a recommendation.');
  }
  return saveScholarlyPaper({ entities, paper, expectedOwnerId });
}
