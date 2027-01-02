// "Following" a topic is an active scholarly watchlist.
import { hasPlan } from './billing-contract.mjs';

export const FREE_TOPIC_LIMIT = 1;
const RECENT_MS = 14 * 24 * 60 * 60 * 1000;
const key = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const followedTopics = watchlists => (Array.isArray(watchlists) ? watchlists : [])
  .filter(item => item?.active && item.query && item.type !== 'funding program');

export const isFollowing = (watchlists, topic) => followedTopics(watchlists).some(item => key(item.query) === key(topic));

/** Radar and its many watchlists belong to Pro; while plans are not sold everything is open. */
export function topicLimit(billing) {
  return billing?.billing_configured && !hasPlan(billing.plan, 'pro') ? FREE_TOPIC_LIMIT : Infinity;
}

/** What the daily or manual checks found lately for topics still followed, newest first. */
export function recentFinds(discoveries, watchlists, now = Date.now()) {
  const followed = new Set(followedTopics(watchlists).map(item => item.id));
  return (Array.isArray(discoveries) ? discoveries : [])
    .map(item => ({ item, time: Date.parse(item?.detectedAt || '') }))
    .filter(({ item, time }) => item?.title && !item.dismissed && item.type === 'paper'
      && followed.has(item.watchlistId) && now - time < RECENT_MS && time <= now)
    .sort((a, b) => b.time - a.time)
    .map(({ item }) => item);
}
