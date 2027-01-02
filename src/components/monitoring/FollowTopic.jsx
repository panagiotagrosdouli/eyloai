import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { getBillingStatus } from '@/lib/billing';
import { getCapabilities } from '@/lib/capabilities';
import { followedTopics, isFollowing, recentFinds, topicLimit } from '@/lib/followed-topics.mjs';
import { monitoringStore, runAllWatchlists } from '@/lib/monitoring-service';

const snapshot = () => ({ watchlists: monitoringStore.watchlists(), discoveries: monitoringStore.discoveries() });

function useTopics(ownerId) {
  const [state, setState] = useState(snapshot);
  useEffect(() => {
    const refresh = () => setState(snapshot());
    refresh();
    return monitoringStore.subscribe(refresh, ownerId);
  }, [ownerId]);
  return state;
}

/** One press: new papers about this topic will wait on Home. */
export default function FollowTopic({ topic, className = '' }) {
  const { user } = useAuth();
  const ownerId = user?.id || null;
  const { watchlists } = useTopics(ownerId);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const query = String(topic || '').trim().slice(0, 300);
  const following = isFollowing(watchlists, query);
  const current = followedTopics(watchlists)[0];
  if (!ownerId || !query) return null;

  const add = () => { monitoringStore.addWatchlist({ query, type: 'topic' }); setBlocked(false); };
  const follow = async () => {
    setBusy(true);
    try {
      // Changes reach the account in the background; load what it already holds first.
      await monitoringStore.hydrate(ownerId);
      if (isFollowing(monitoringStore.watchlists(), query)) return;
      const limit = topicLimit(await getBillingStatus(ownerId).catch(() => null));
      if (followedTopics(monitoringStore.watchlists()).length >= limit) setBlocked(true);
      else add();
    } finally { setBusy(false); }
  };
  const replace = () => {
    followedTopics(monitoringStore.watchlists()).forEach(item => monitoringStore.updateWatchlist(item.id, { active: false }));
    add();
  };

  if (following) return <span className={className} role="status"><BellRing size={16} aria-hidden="true" /> Following this topic</span>;
  return <>
    <button type="button" className={className} disabled={busy} onClick={() => void follow()}>
      {busy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />} Follow this topic
    </button>
    {blocked && current && <div role="status" className="basis-full rounded-xl border border-border bg-card p-4 text-sm leading-6 text-foreground">
      <p>The free plan follows one topic at a time. You follow: <strong translate="no">{current.query}</strong></p>
      <div className="mt-2 flex flex-wrap gap-4">
        <button type="button" onClick={replace} className="min-h-11 font-semibold text-primary underline underline-offset-4">Follow this one instead</button>
        <Link to="/pricing" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">See plans</Link>
      </div>
    </div>}
  </>;
}

/**
 * The reason to come back: what was found for the topics this person follows.
 * Home shows it first when there is news (newsOnly) and lower down otherwise.
 */
export function FollowedTopics({ ownerId, suggestion = '', newsOnly = false }) {
  const { watchlists, discoveries } = useTopics(ownerId);
  const [daily, setDaily] = useState(false);
  const [check, setCheck] = useState({ busy: false, message: '' });
  useEffect(() => {
    let active = true;
    getCapabilities().then(result => { if (active) setDaily(Boolean(result.scheduled_monitoring)); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const topics = followedTopics(watchlists);
  const finds = recentFinds(discoveries, watchlists);

  const checkNow = async () => {
    setCheck({ busy: true, message: '' });
    try {
      const result = await runAllWatchlists();
      setCheck({ busy: false, message: result.failedWatchlists || result.failedSources ? 'Some sources did not answer. Try again later.' : result.discovered ? 'New results added.' : 'Nothing new right now.' });
    } catch { setCheck({ busy: false, message: 'The check did not complete. Try again.' }); }
  };

  if (newsOnly !== finds.length > 0 || (!topics.length && !suggestion)) return null;
  return (
    <section className={`home-follow${newsOnly ? ' is-news' : ''}`} aria-labelledby="follow-heading">
      <h2 id="follow-heading">{topics.length ? 'New on topics you follow' : 'Let new papers come to you'}</h2>
      {!topics.length ? (
        <div className="home-follow-offer">
          <p>Follow your last search and new papers about it will wait for you here: <strong translate="no">{suggestion}</strong></p>
          <FollowTopic topic={suggestion} className="calm-button is-primary" />
        </div>
      ) : <>
        {finds.length > 0 ? (
          <ul className="home-rows">
            {finds.slice(0, 4).map(item => (
              <li key={item.id}>
                <a href={item.sourceUrl || undefined} target="_blank" rel="noopener noreferrer">
                  <BellRing size={20} aria-hidden="true" />
                  <span className="calm-title" translate="no">{item.title}</span>
                  <span className="calm-kind" translate="no">{[item.watchQuery, item.year].filter(Boolean).join(', ')}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="calm-state">{daily ? 'EYLO looks once a day. What it finds will appear here.' : 'Nothing found yet. Check whenever you want fresh results.'}</p>}
        <ul className="home-follow-topics" aria-label="Topics you follow">
          {topics.map(item => (
            <li key={item.id}><span translate="no">{item.query}</span>
              <button type="button" className="calm-link" aria-label={`Stop following ${item.query}`} onClick={() => monitoringStore.updateWatchlist(item.id, { active: false })}>Stop</button></li>
          ))}
        </ul>
        <p className="home-follow-check">
          <button type="button" className="calm-link" disabled={check.busy} onClick={() => void checkNow()}>{check.busy ? 'Checking…' : 'Check now'}</button>
          <span role="status">{check.message}</span>
        </p>
      </>}
    </section>
  );
}
