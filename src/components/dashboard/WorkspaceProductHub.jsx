import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, DIRECTORY, rankDirectoryTools, toolHref } from '@/lib/product-directory.mjs';

export default function WorkspaceProductHub() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  // Privileged operations remain in their existing role-controlled destinations.
  const entries = DIRECTORY.filter(item => item.slug !== 'admin');
  const matches = rankDirectoryTools(entries.filter(item => category === 'All' || item.category === category), query);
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
      <p role="status" className="mb-3 text-xs text-muted-foreground">{matches.length} tool entries</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((item, index) => <Link key={item.slug + ':' + index} to={toolHref(item)} className="rounded-xl border border-border bg-card p-4 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="text-xs text-muted-foreground">{item.category}</span>
          <h3 className="mt-1 text-sm font-semibold">{item.title}</h3>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
        </Link>)}
      </div>
      {!matches.length && <p className="py-5 text-sm text-muted-foreground">No matching tools. Try another search or category.</p>}
      <Link to="/tools" className="mt-5 inline-block text-sm font-semibold text-primary">Open full tool directory</Link>
    </section>
  );
}
