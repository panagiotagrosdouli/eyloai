import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, DIRECTORY, rankDirectoryTools, toolHref } from '@/lib/product-directory.mjs';

export default function WorkspaceProductHub() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [favorites, setFavorites] = useState([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const toggleFavorite = slug => setFavorites(previous => previous.includes(slug) ? previous.filter(value => value !== slug) : [...previous, slug]);
  // Privileged operations remain in their existing role-controlled destinations.
  const entries = DIRECTORY.filter(item => item.slug !== 'admin');
  const matches = rankDirectoryTools(entries.filter(item => (category === 'All' || item.category === category) && (!favoritesOnly || favorites.includes(item.slug))), query);
  return (
    <section aria-labelledby="workspace-products-title" className="eylo-page mx-auto max-w-7xl pb-8">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your private workspace</p>
        <h2 id="workspace-products-title" className="mt-2 text-2xl font-semibold">Explore your research tools</h2>
        <p className="mt-2 text-sm text-muted-foreground">Find research, writing, learning and collaboration tools in one place. Availability and permissions vary by tool.</p>
      </div>
      <label htmlFor="workspace-product-search" className="text-sm font-medium">Find a tool</label>
      <input id="workspace-product-search" type="search" value={query} onChange={event => setQuery(event.target.value)} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" placeholder="Search tools or research tasks" />
      <div role="group" aria-label="Tool categories" className="my-4 flex flex-wrap gap-2">
        {CATEGORIES.map(name => <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)} className={`min-h-11 rounded-xl border px-3 text-sm ${category === name ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card'}`}>{name}</button>)}
      </div>
      <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)} className="mb-3 min-h-11 rounded-xl border border-border px-3 text-sm">Favorites ({favorites.length})</button>
      <p className="mb-3 text-xs text-muted-foreground">Favorites are temporary for this dashboard visit.</p>
      <p role="status" className="mb-3 text-xs text-muted-foreground">{matches.length} tool entries</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((item, index) => <article key={item.slug + ':' + index} className="rounded-xl border border-border bg-card p-4">
          <Link to={toolHref(item)} className="block rounded-lg hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="text-xs text-muted-foreground">{item.category}</span>
          <h3 className="mt-1 text-sm font-semibold">{item.title}</h3>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
          </Link>
          <button type="button" aria-pressed={favorites.includes(item.slug)} aria-label={`Favorite ${item.title}`} onClick={() => toggleFavorite(item.slug)} className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm">{favorites.includes(item.slug) ? "★ Favorited" : "☆ Favorite"}</button>
        </article>)}
      </div>
      {!matches.length && <p className="py-5 text-sm text-muted-foreground">No matching tools. Try another search or category.</p>}
      <Link to="/tools" className="mt-5 inline-block text-sm font-semibold text-primary">Open full tool directory</Link>
    </section>
  );
}
