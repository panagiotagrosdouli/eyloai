import { isCareerDeadlineExpired, plainText } from '../src/lib/remotive-feed.mjs';

// Vacancy RSS feeds that the universities publish themselves. EYLO shows the
// title, employer, dates and a link back; the full notice stays at the source.
export const UNIVERSITY_FEEDS = Object.freeze([
  { employer: 'University of Nottingham', url: 'https://jobs.nottingham.ac.uk/rss/rss.aspx?cat=213' },
  { employer: 'University of Southampton', url: 'https://jobs.soton.ac.uk/RSS/rss.aspx?cat=882' },
  { employer: 'University of Southampton', url: 'https://jobs.soton.ac.uk/RSS/rss.aspx?cat=150' },
  { employer: 'University of Leeds', url: 'https://jobs.leeds.ac.uk/rss/rss.aspx', categories: /research|academic|student/i },
]);
const TIMEOUT_MS = 8000;
const MAX_FEED_CHARACTERS = 4_000_000;
const MAX_ITEMS_PER_FEED = 80;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function field(block, tag) {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1') : '';
}

function closingDate(text) {
  const match = text.match(/Closing Date:\s*(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/i);
  const month = match ? MONTHS.indexOf(match[2].toLowerCase()) : -1;
  if (!match || month < 0) return '';
  return `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

/** @param {string} xml @param {{employer: string, url: string, categories?: RegExp}} feed */
export function parseUniversityFeed(xml, feed, now = Date.now()) {
  const text = String(xml || '');
  if (text.length > MAX_FEED_CHARACTERS || !/<rss\b/i.test(text) || !/<channel\b/i.test(text)) {
    throw new Error('University feed returned an unrecognized document.');
  }
  const host = new URL(feed.url).hostname;
  const items = [];
  const seen = new Set();
  for (const [, block] of text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    if (items.length >= MAX_ITEMS_PER_FEED) break;
    const title = plainText(field(block, 'title')).slice(0, 240);
    let link;
    try { link = new URL(plainText(field(block, 'link'))); } catch { continue; }
    if (!title || link.protocol !== 'https:' || link.hostname !== host || link.username || link.password || seen.has(link.href)) continue;
    // A whole-university feed also lists administrative and estates posts.
    const category = plainText(field(block, 'category')).slice(0, 100);
    if (feed.categories && !feed.categories.test(category)) continue;
    const body = plainText(field(block, 'description'));
    const deadline = closingDate(body);
    if (isCareerDeadlineExpired(deadline, now)) continue;
    seen.add(link.href);
    const published = Date.parse(plainText(field(block, 'pubDate')));
    items.push({
      id: link.href,
      title,
      organization: feed.employer,
      country: 'United Kingdom',
      description: '',
      category,
      published_at: Number.isFinite(published) ? new Date(published).toISOString() : '',
      deadline,
      source: feed.employer,
      source_url: link.href,
      location_scope: 'restricted',
      eligible_regions: ['europe'],
    });
  }
  return items;
}

export async function loadUniversityJobs(fetchImpl = globalThis.fetch) {
  const settled = await Promise.allSettled(UNIVERSITY_FEEDS.map(async feed => {
    const response = await fetchImpl(feed.url, {
      headers: { accept: 'application/rss+xml, text/xml, application/xml', 'user-agent': 'EYLO career listings' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`University feed returned ${response.status}`);
    return parseUniversityFeed(await response.text(), feed);
  }));
  // A current vacancy can be listed in two feeds of the same university.
  const items = [...new Map(settled.flatMap(result => result.status === 'fulfilled' ? result.value : []).map(item => [item.id, item])).values()];
  const failed = [...new Set(settled.flatMap((result, index) => result.status === 'rejected' ? [UNIVERSITY_FEEDS[index].employer] : []))];
  return { items, failed };
}
