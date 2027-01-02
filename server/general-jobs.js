import { applyCors } from '../src/lib/api-cors.mjs';
import { classifyRemotiveLocation, isCareerDeadlineExpired, normalizeRemotiveItem, parseRemotiveSnapshot, plainText } from '../src/lib/remotive-feed.mjs';
import { loadUniversityJobs } from './university-jobs.mjs';
const FEEDS = [
  { source: 'Arbeitnow Europe', url: 'https://www.arbeitnow.com/api/job-board-api?page=1', region: 'Europe' },
  { source: 'Arbeitnow UK', url: 'https://www.arbeitnow.co.uk/api/job-board-api?page=1', region: 'United Kingdom' },
];
const REMOTIVE_FEED_URL = 'https://raw.githubusercontent.com/panagiotagrosdouli/eyloai/career-feed/remotive-jobs.json';
const TIMEOUT_MS = 10000;
const MAX_ITEMS_PER_FEED = 300;
const MAX_REMOTIVE_ITEMS = 500;

function safePostingUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && /(^|\.)arbeitnow\.(com|co\.uk)$/i.test(url.hostname)
      ? url.toString()
      : '';
  } catch {
    return '';
  }
}

function normalizePublicationTimestamp(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return '';
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const date = new Date(seconds * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}

function normalizeDeadline(value) {
  if (typeof value !== 'string') return '';
  const deadline = value.trim();
  return deadline.length <= 40 && Number.isFinite(Date.parse(deadline)) ? deadline : '';
}

function normalizeJob(job, feed) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) return null;
  const deadline = normalizeDeadline(job.deadline || job.application_deadline);
  if (isCareerDeadlineExpired(deadline)) return null;
  const sourceUrl = safePostingUrl(job.url);
  const title = plainText(job.title || '');
  if (!sourceUrl || !title) return null;
  const country = plainText(job.location || feed.region);
  const geographic = classifyRemotiveLocation(country);
  const feedRegion = feed.region === 'Europe' || feed.region === 'United Kingdom' ? 'europe' : '';
  const eligibleRegions = geographic.location_scope === 'worldwide' || geographic.eligible_regions.length
    ? geographic.eligible_regions
    : feedRegion ? [feedRegion] : [];
  return {
    id: feed.source.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + String(job.slug || job.id || sourceUrl),
    title,
    organization: plainText(job.company_name || ''),
    country,
    description: plainText(job.description || '').slice(0, 700),
    published_at: normalizePublicationTimestamp(job.created_at),
    work_arrangement: job.remote === true ? 'Remote' : '',
    salary: plainText(job.salary || ''),
    job_type: plainText(job.job_type || job.employment_type || ''),
    deadline,
    source: feed.source,
    source_url: sourceUrl,
    location_scope: geographic.location_scope === 'unspecified' && feedRegion ? 'restricted' : geographic.location_scope,
    eligible_regions: eligibleRegions,
  };
}

function normalizeRemotiveJob(job) {
  const item = normalizeRemotiveItem(job);
  return item ? { ...item, description: item.description.slice(0, 700) } : null;
}

async function loadRemotiveJobs() {
  const upstream = await fetch(REMOTIVE_FEED_URL, {
    headers: { accept: 'application/json', 'user-agent': 'EYLO career listings' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!upstream.ok) throw new Error('Remotive snapshot returned ' + upstream.status);
  const snapshot = parseRemotiveSnapshot(await upstream.text());
  const items = snapshot.items.slice(0, MAX_REMOTIVE_ITEMS).map(normalizeRemotiveJob).filter(Boolean);
  if (!items.length) throw new Error('Remotive snapshot has no usable listings.');
  return {
    items,
    retrieved_at: typeof snapshot.retrieved_at === 'string' ? snapshot.retrieved_at : null,
    age_hours: Math.max(0, (Date.now() - Date.parse(snapshot.retrieved_at)) / 3600000),
  };
}

export default async function handler(request, response) {
  if (applyCors(request, response, ['GET'])) return;
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET, OPTIONS');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  const sourceNames = [...FEEDS.map(feed => feed.source), 'Remotive'];
  const requests = [
    ...FEEDS.map(async feed => {
      const upstream = await fetch(feed.url, {
        headers: { accept: 'application/json', 'user-agent': 'EYLO career listings' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!upstream.ok) throw new Error(feed.source + ' returned ' + upstream.status);
      const payload = await upstream.json();
      if (!Array.isArray(payload?.data)) throw new Error(feed.source + ' returned an invalid jobs feed');
      const data = payload.data;
      return data.slice(0, MAX_ITEMS_PER_FEED).map(job => normalizeJob(job, feed)).filter(Boolean);
    }),
    loadRemotiveJobs(),
  ];
  const [results, universities] = await Promise.all([Promise.allSettled(requests), loadUniversityJobs()]);
  const generalItems = results.flatMap((result, index) => result.status !== 'fulfilled'
    ? []
    : index === FEEDS.length ? result.value.items.map(item => ({
      ...item,
      snapshot_retrieved_at: result.value.retrieved_at,
      snapshot_is_stale: result.value.age_hours > 48,
    })) : result.value);
  const items = [...generalItems, ...universities.items];
  const remoteSnapshotResult = results[FEEDS.length];
  let remotiveSnapshotAt = null;
  let remotiveSnapshotAgeHours = null;
  let remotiveSnapshotIsStale = false;
  if (remoteSnapshotResult && remoteSnapshotResult.status === 'fulfilled') {
    remotiveSnapshotAt = remoteSnapshotResult.value.retrieved_at;
    remotiveSnapshotAgeHours = remoteSnapshotResult.value.age_hours;
    remotiveSnapshotIsStale = remotiveSnapshotAgeHours > 48;
  }
  const failed = [
    ...results.flatMap((result, index) => result.status === 'rejected' ? [sourceNames[index]] : []),
    ...universities.failed,
  ];
  results.forEach((result, index) => {
    // Our own fixed source name and status text only; no query is sent here.
    if (result.status === 'rejected') console.warn('Career feed failed', { source: sourceNames[index], reason: String(result.reason?.message || result.reason?.name || 'unknown').slice(0, 120) });
  });
  if (!items.length) {
    return response.status(502).json({
      error: 'Free general career listings are temporarily unavailable.',
      failed_sources: failed,
    });
  }

  response.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=43200');
  return response.status(200).json({
    source: 'Arbeitnow, Remotive and university vacancy feeds',
    coverage: ['Europe', 'United Kingdom', 'global remote roles subject to each listing’s location rules'],
    retrieved_at: new Date().toISOString(),
    attribution_url: 'https://www.arbeitnow.com/',
    remotive_attribution_url: 'https://remotive.com/remote-jobs/api',
    remotive_provider_delay_hours: 24,
    remotive_snapshot_retrieved_at: remotiveSnapshotAt,
    remotive_snapshot_age_hours: remotiveSnapshotAgeHours,
    remotive_snapshot_is_stale: remotiveSnapshotIsStale,
    items,
    failed_sources: failed,
  });
}
