import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ClipboardCheck, RotateCcw } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
// Import only the public roadmap snapshot fields; do not bundle the engineering evidence register.
import { products, scope, audited_main_commit, inventory_commit } from '../../docs/integration/product-matrix.json';
import { buildProductEngineeringStatusSnapshot, summarizeProductEngineering, ENGINEERING_STATUS_LEVELS } from '@/lib/product-engineering-status.mjs';
import {
  MASTER_DEVELOPMENT_ROADMAP,
  MASTER_ROADMAP_TOTAL,
  readMasterRoadmapProgress,
  writeMasterRoadmapProgress,
} from '@/lib/master-development-roadmap.mjs';

function getLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function MasterDevelopmentRoadmap() {
  const { user } = useAuth();
  const userId = user?.id || null;
  const [progress, setProgress] = useState({ ownerId: null, completed: [] });
  const [saveError, setSaveError] = useState(false);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    setStorageReady(false);
    if (!userId) {
      setProgress({ ownerId: null, completed: [] });
      setStorageReady(true);
      return;
    }
    setProgress({ ownerId: userId, completed: readMasterRoadmapProgress(getLocalStorage(), userId) });
    setSaveError(false);
    setStorageReady(true);
  }, [userId]);

  const completed = progress.ownerId === userId ? progress.completed : [];
  const completedSet = useMemo(() => new Set(completed), [completed]);
  const percentage = Math.round(completed.length / MASTER_ROADMAP_TOTAL * 100);
  const engineeringSnapshot = useMemo(() => buildProductEngineeringStatusSnapshot({ products, scope, audited_main_commit, inventory_commit }), []);
  const [productQuery, setProductQuery] = useState('');
  const [blockersOnly, setBlockersOnly] = useState(false);
  const inventorySummary = useMemo(() => summarizeProductEngineering(engineeringSnapshot), [engineeringSnapshot]);
  const visibleProducts = useMemo(() => {
    const query = productQuery.trim().toLocaleLowerCase();
    const candidates = (engineeringSnapshot?.products || []).filter(product => !blockersOnly || product.status === 'BLOCKED');
    if (!query) return candidates;
    return candidates.filter(product =>
      String(product.id).includes(query)
      || product.name.toLocaleLowerCase().includes(query)
      || product.verifiedScope.toLocaleLowerCase().includes(query)
      || product.remainingGaps.toLocaleLowerCase().includes(query)
      || product.status.toLocaleLowerCase().includes(query));
  }, [engineeringSnapshot, productQuery, blockersOnly]);

  const updateItem = (itemId, checked) => {
    const next = checked
      ? [...completed, itemId]
      : completed.filter(id => id !== itemId);
    const unique = [...new Set(next)];
    setProgress({ ownerId: userId, completed: unique });
    setSaveError(!writeMasterRoadmapProgress(getLocalStorage(), userId, unique));
  };

  const resetProgress = () => {
    if (!window.confirm('Clear all manually completed roadmap items for this account?')) return;
    setProgress({ ownerId: userId, completed: [] });
    setSaveError(!writeMasterRoadmapProgress(getLocalStorage(), userId, []));
  };

  if (!storageReady || progress.ownerId !== userId) {
    return <main className="mx-auto max-w-5xl px-4 py-8" role="status">Loading your private roadmap…</main>;
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8" aria-labelledby="roadmap-title">
      <header className="rounded-2xl border border-border bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardCheck size={22} aria-hidden="true" /></span>
            <div>
              <p className="text-sm font-medium text-muted-foreground">EYLO · Manual progress tracker</p>
              <h1 id="roadmap-title" className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Master development roadmap</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Mark a criterion only after you have reviewed and verified it. This checklist never reads GitHub status or marks work complete automatically.</p>
            </div>
          </div>
          <button type="button" onClick={resetProgress} disabled={completed.length === 0} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
            <RotateCcw size={15} aria-hidden="true" /> Reset progress
          </button>
        </div>
        <div className="mt-6" aria-label={`${completed.length} of ${MASTER_ROADMAP_TOTAL} roadmap criteria completed`}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-3xl font-bold tabular-nums">{completed.length}<span className="text-lg font-medium text-muted-foreground">/{MASTER_ROADMAP_TOTAL}</span></p>
            <p className="text-sm text-muted-foreground">{percentage}% complete</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Roadmap completion" aria-valuemin={0} aria-valuemax={MASTER_ROADMAP_TOTAL} aria-valuenow={completed.length}>
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percentage}%` }} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Progress is saved in this browser under your account. It is not synced to other devices.</p>
          {saveError && <p className="mt-2 text-sm text-destructive" role="alert">The browser could not save this change. Check local storage access and retry.</p>}
        </div>
      </header>

      <div className="space-y-4">
        {MASTER_DEVELOPMENT_ROADMAP.map((category, index) => {
          const categoryComplete = category.items.filter(item => completedSet.has(item.id)).length;
          return (
            <section key={category.id} className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby={`roadmap-${category.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id={`roadmap-${category.id}`} className="text-lg font-semibold">{index + 1}. {category.title}</h2>
                <span className="text-sm tabular-nums text-muted-foreground">{categoryComplete}/{category.items.length}</span>
              </div>
              <ul className="mt-3 divide-y divide-border">
                {category.items.map(item => {
                  const checked = completedSet.has(item.id);
                  const inputId = `roadmap-item-${item.id}`;
                  return (
                    <li key={item.id} className="py-3 first:pt-1 last:pb-1">
                      <label htmlFor={inputId} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-secondary/50">
                        <input id={inputId} type="checkbox" checked={checked} onChange={event => updateItem(item.id, event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" />
                        <span className={`flex-1 text-sm leading-6 ${checked ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{item.label}</span>
                        {checked && <Check size={16} aria-label="Completed manually" className="shrink-0 text-primary" />}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="engineering-status-title">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Separate from your personal checkboxes</p>
          <h2 id="engineering-status-title" className="mt-1 text-xl font-bold">77-product engineering evidence</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">This read-only snapshot reports what the repository inventory recorded. It does not use this page’s manual checklist, file existence, or routes to claim completion.</p>
        </div>
        {engineeringSnapshot ? <>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm leading-6" role="note">
            <p className="font-semibold">Historical inventory — refresh before relying on these statuses.</p>
            <p className="mt-1">Inventory commit <code className="break-all">{engineeringSnapshot.inventoryCommit || 'not recorded'}</code>; audited main <code className="break-all">{engineeringSnapshot.auditedMainCommit || 'not recorded'}</code>. Current GitHub pull request states are not fetched here.</p>
          </div>
          <p className="text-xs text-muted-foreground">Evidence stages: {ENGINEERING_STATUS_LEVELS.join(' → ')}. Product status is taken from each row’s documented blockers and implementation label. The latest validated commit below means the inventory’s test-source commit, not proof that the same tests pass on today’s main.</p>
          {inventorySummary && <section aria-label="Historical product inventory summary" className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[{label:'Recorded products',value:inventorySummary.recorded+' / '+inventorySummary.expected},{label:'In development',value:inventorySummary.inDevelopment},{label:'Implementation recorded',value:inventorySummary.implemented},{label:'Blocked',value:inventorySummary.blocked}].map(item=><div key={item.label} className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{item.value}</p></div>)}
            </div>
            <p className="text-xs text-muted-foreground">Implementation and blockers are independent: a product can have working code and still be blocked for release. No current CI, staging or production acceptance is inferred.</p>
            {inventorySummary.missing>0&&<p role="alert" className="text-sm">Incomplete inventory: missing product IDs {engineeringSnapshot.missingIds.join(', ')}.</p>}
          </section>}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-2"><p className="text-sm font-medium">{visibleProducts.length} of {engineeringSnapshot.productCount} inventory records shown</p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={blockersOnly} onChange={event=>setBlockersOnly(event.target.checked)} /> Show blocked products only</label></div>
            <label className="grid w-full gap-1 text-xs font-medium text-muted-foreground sm:max-w-sm">Search products
              <input type="search" value={productQuery} onChange={event => setProductQuery(event.target.value)} placeholder="ID, name, status or gap" className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground" />
            </label>
          </div>
          <div className="space-y-2">
            {visibleProducts.map(product => (
              <details key={product.id} className="group rounded-xl border border-border px-3 py-2">
                <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-md font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex items-center gap-2"><ChevronDown size={16} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180" />{product.id}. {product.name}</span>
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs">{product.status}</span>
                </summary>
                <div className="mt-3 space-y-3 border-t border-border pt-3 text-sm leading-6">
                  <p><strong>Inventory status:</strong> {product.historicalStatus}</p>
                  <p><strong>Recorded implementation stage:</strong> {product.implementationStage}</p>
                  <p><strong>Recorded implementation scope:</strong> {product.verifiedScope || 'No scope recorded'}</p>
                  <p><strong>Remaining gaps / acceptance:</strong> {product.remainingGaps || 'No gap record available'}</p>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {[
                      ['Frontend routes', product.frontendRoutes.map(route => route.path).join(', ') || 'Not recorded'],
                      ['Backend services', product.backendServices.join(', ') || 'None recorded'],
                      ['Supabase entities', product.databaseEntities.join(', ') || 'None recorded'],
                      ['Migrations', product.migrationFiles.length ? `${product.migrationFiles.length} recorded` : 'None recorded'],
                      ['Automated tests', product.testFiles.join(', ') || 'Not recorded'],
                      ['Test evidence', product.automatedTestEvidence || 'Not recorded'],
                      ['Integration evidence', product.integrationTestEvidence || 'Not recorded'],
                      ['Latest test-source commit', product.latestValidatedCommit || 'Not recorded'],
                      ['Implementation commit', product.implementationCommit || 'Not recorded'],
                      ['Pull request references', product.pullRequestReferences.length ? product.pullRequestReferences.map(id => `#${id}`).join(', ') : 'None recorded'],
                      ['Pull request status', product.pullRequestStatus],
                      ['Staging acceptance', product.stagingAcceptance],
                      ['Production acceptance', product.productionAcceptance],
                      ['Deployment dependencies', product.deploymentDependencies.join(', ') || 'None recorded'],
                      ['Blockers', product.blockers.join('; ') || 'No blockers recorded in this snapshot'],
                    ].map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-secondary/40 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
                  </dl>
                </div>
              </details>
            ))}
            {visibleProducts.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground" role="status">No products match that search.</p>}
          </div>
        </> : <p role="status" className="text-sm text-muted-foreground">The product evidence inventory is missing, malformed or contains ambiguous IDs.</p>}
      </section>
    </main>
  );
}
