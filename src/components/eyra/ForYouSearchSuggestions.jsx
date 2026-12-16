import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { base44 } from '@/api/base44Client';
import { deriveResearchSearchSuggestions } from '@/lib/for-you-search-suggestions.mjs';

export default function ForYouSearchSuggestions() {
  const { user, status } = useAuth();
  if (status !== 'authenticated' || !user?.id) return null;
  return <PrivateSearchSuggestions key={user.id} ownerId={user.id} />;
}

function PrivateSearchSuggestions({ ownerId }) {
  const [state, setState] = useState({ status: 'loading', suggestions: [], partial: false });
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      base44.auth.me(),
      base44.entities.SearchHistory.list('-created_date', 20, ownerId),
    ]).then(async ([profile, history]) => {
      if (!active) return;
      if (profile.status === 'fulfilled' && profile.value?.id !== ownerId) throw new Error('Account changed');
      const current = await base44.auth.me();
      if (!active) return;
      if (current?.id !== ownerId) throw new Error('Account changed');
      const suggestions = deriveResearchSearchSuggestions({
        interests: profile.status === 'fulfilled' ? profile.value.research_interests : [],
        searches: history.status === 'fulfilled' ? history.value : [],
      });
      setState({ status: 'ready', suggestions, partial: profile.status !== 'fulfilled' || history.status !== 'fulfilled' });
    }).catch(() => {
      if (active) setState({ status: 'unavailable', suggestions: [], partial: true });
    });
    return () => { active = false; };
  }, [ownerId]);

  return <section className="rounded-2xl border border-border bg-card p-5" aria-labelledby="for-you-suggestions-title">
    <h2 id="for-you-suggestions-title" className="font-heading text-lg font-bold">Research starting points</h2>
    <p className="mt-1 text-xs text-muted-foreground">Suggestions from your saved interests and recent searches, not verified papers. Select a query to open Literature Search and send it to scholarly providers.</p>
    {state.status === 'loading' && <p role="status" className="mt-3 text-xs">Loading private search suggestions…</p>}
    {state.partial && <p role="status" className="mt-3 text-xs text-muted-foreground">Some saved search context is unavailable.</p>}
    {state.status === 'ready' && !state.suggestions.length && <p className="mt-3 text-xs text-muted-foreground">Save a research interest or run a literature search to see suggestions here.</p>}
    {state.suggestions.length > 0 && <ul className="mt-3 space-y-2">{state.suggestions.map(item => <li key={item.query}>
      <Link to={item.href} className="block rounded-xl border border-border px-3 py-3 hover:bg-secondary focus-visible:outline focus-visible:outline-2">
        <span className="block break-words text-sm font-medium">{item.query}</span>
        <span className="block text-xs text-muted-foreground">{item.reason} · Search literature</span>
      </Link>
    </li>)}</ul>}
  </section>;
}
