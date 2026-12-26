import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, DIRECTORY, rankDirectoryTools, toolHref } from '@/lib/product-directory.mjs';

import { readDirectoryState, writeDirectoryState, toggleFavoriteTool, recordRecentTool, recommendRelatedTools } from '@/lib/product-directory-state.mjs';
export default function WorkspaceProductHub({ ownerId }) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState('All');
  const [directoryState, setDirectoryState] = useState(() => readDirectoryState(ownerId, DIRECTORY));
  const [storageFailed, setStorageFailed] = useState(false);
  const favorites = directoryState.favorites;
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const updateDirectory = (operation, slug) => {
    const current = storageFailed ? directoryState : readDirectoryState(ownerId, DIRECTORY);
    const next = operation(current, slug);
    setDirectoryState(next);
    setStorageFailed(!writeDirectoryState(ownerId, next, DIRECTORY));
  };
  const toggleFavorite = slug => updateDirectory(toggleFavoriteTool, slug);
  const recordRecent = slug => updateDirectory(recordRecentTool, slug);
  // Privileged operations remain in their existing role-controlled destinations.
  const entries = DIRECTORY.filter(item => item.slug !== 'admin');
  const recommended = recommendRelatedTools(entries, directoryState);
  const matches = rankDirectoryTools(entries.filter(item => (category === 'All' || item.category === category) && (!favoritesOnly || favorites.includes(item.slug))), query);
  return (
    <section aria-labelledby="workspace-products-title" className="eylo-page mx-auto max-w-7xl pb-8">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your private workspace</p>
        <h2 id="workspace-products-title" className="mt-2 text-2xl font-semibold">Explore your research tools</h2>
        <p className="mt-2 text-sm text-muted-foreground">Find research, writing, learning and collaboration tools in one place. Availability and permissions vary by tool.</p>
      </div>
      {directoryState.recent.some(slug => entries.some(item => item.slug === slug)) && (
        <div className="mb-5">
          <h3 className="mb-2 text-sm font-semibold">Recently opened tools</h3>
          <div className="flex flex-wrap gap-2">
            {directoryState.recent.map(slug => {
              const item = entries.find(entry => entry.slug === slug);
              return item ? <Link key={slug} to={toolHref(item)} onClick={() => recordRecent(slug)} className="rounded-xl border border-border px-3 py-3 text-sm">{item.title}</Link> : null;
            })}
          </div>
        </div>
      )}
      {recommended.length > 0 && (
        <section aria-labelledby="related-tools-title" className="mb-5">
          <h3 id="related-tools-title" className="text-sm font-semibold">Suggested for you</h3>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">Related to your recently opened or favorite tools. Suggestions use tool categories, not AI analysis of your research.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {recommended.map(item => (
              <Link key={item.slug} to={toolHref(item)} onClick={() => recordRecent(item.slug)} className="rounded-xl border border-border bg-card p-4 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <span className="text-xs text-muted-foreground">{item.category}</span>
                <h4 className="mt-1 text-sm font-semibold">{item.title}</h4>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
      <button type="button" aria-expanded={expanded} aria-controls="home-tool-browser" onClick={() => setExpanded(value => !value)} className="mb-4 min-h-11 rounded-xl border border-border px-4 text-sm font-semibold">{expanded ? 'Hide tool browser' : 'Browse tools and favorites'}</button>
      {expanded && <div id="home-tool-browser">
      <label htmlFor="workspace-product-search" className="text-sm font-medium">Find a tool</label>
      <input id="workspace-product-search" type="search" value={query} onChange={event => setQuery(event.target.value)} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" placeholder="Search tools or research tasks" />
      <div role="group" aria-label="Tool categories" className="my-4 flex flex-wrap gap-2">
        {CATEGORIES.map(name => <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)} className={`min-h-11 rounded-xl border px-3 text-sm ${category === name ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card'}`}>{name}</button>)}
      </div>
      <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)} className="mb-3 min-h-11 rounded-xl border border-border px-3 text-sm">Favorites ({favorites.length})</button>
      <p className="mb-3 text-xs text-muted-foreground">{storageFailed ? 'Browser storage unavailable. Changes may not survive this visit.' : 'Favorites and recent tools are saved on this browser for your account.'}</p>
      <p role="status" className="mb-3 text-xs text-muted-foreground">{matches.length} tool entries</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((item, index) => <article key={item.slug + ':' + index} className="rounded-xl border border-border bg-card p-4">
          <Link to={toolHref(item)} onClick={() => recordRecent(item.slug)} className="block rounded-lg hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="text-xs text-muted-foreground">{item.category}</span>
          <h3 className="mt-1 text-sm font-semibold">{item.title}</h3>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
          </Link>
          <button type="button" aria-pressed={favorites.includes(item.slug)} aria-label={`Favorite ${item.title}`} onClick={() => toggleFavorite(item.slug)} className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm">{favorites.includes(item.slug) ? "★ Favorited" : "☆ Favorite"}</button>
        </article>)}
      </div>
      {!matches.length && <p className="py-5 text-sm text-muted-foreground">No matching tools. Try another search or category.</p>}
      </div>}
      <Link to="/tools" className="mt-5 inline-block text-sm font-semibold text-primary">Open full tool directory</Link>
    </section>
  );
}
