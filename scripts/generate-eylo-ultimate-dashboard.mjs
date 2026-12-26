import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { REQUIRED_PRODUCT_NAMES } from '../src/lib/full-platform-readiness.mjs';
import { PRODUCT_DESTINATIONS, PROJECT_DESTINATIONS } from '../src/lib/product-destinations.mjs';
import { DIRECTORY, toolHref } from '../src/lib/product-directory.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const source = 'docs/release/current-product-acceptance-matrix.json';
const providers = {
  'api/eyra.js': ['EYRA model provider'],
  'api/discovery.js': ['OpenAlex', 'Crossref', 'arXiv', 'Europe PMC', 'Semantic Scholar'],
  'api/opportunities.js': ['Grants.gov'],
  'server/euraxess.js': ['EURAXESS'],
  'server/general-jobs.js': ['Public jobs providers'],
  'api/meeting-room.js': ['LiveKit'],
  'api/monitor.js': ['Scholarly monitoring providers'],
};
const rpc = {
  1: ['complete_recurring_life_task'], 8: ['create_learning_course', 'set_learning_lesson_progress', 'submit_learning_quiz_attempt'],
  11: ['create_quiz', 'submit_quiz_attempt'], 21: ['search_notes', 'search_private_files', 'search_workspace_records', 'search_learning_records'],
  22: ['save_authored_tool_note'], 25: ['run_project_task_workflow'],
  32: ['accept_eylo_team_invite', 'remove_eylo_team_member', 'set_eylo_team_member_role'],
  36: ['create_research_project_with_papers'], 45: ['save_onboarding_life_goal'],
  67: ['submit_supervision_snapshot'], 75: ['transition_time_entry'],
};

export async function buildDashboard() {
  const [inventory, integration, competitive] = await Promise.all([
    read(source), read('docs/integration/product-matrix.json'), read('docs/product-competitive-acceptance.json'),
  ]);
  if ([inventory.products, integration.products, competitive.products, PRODUCT_DESTINATIONS, REQUIRED_PRODUCT_NAMES]
    .some(list => list.length !== 77)) throw new Error('Expected exactly 77 canonical products.');
  const routes = [...inventory.auxiliary_routes, ...inventory.products.flatMap(p => p.declared_routes)];
  const products = REQUIRED_PRODUCT_NAMES.map((name, index) => {
    const number = index + 1;
    const id = 'PDT-' + String(number).padStart(3, '0');
    const record = inventory.products.find(p => p.id === number);
    const detail = integration.products.find(p => p.id === number);
    const criteria = competitive.products.find(p => p.id === id);
    const destination = PRODUCT_DESTINATIONS.find(row => row[0] === number);
    if ([record, detail, criteria].some(p => p?.name !== name) || destination?.[1] !== name
      || destination[2] !== detail.directory_slug || detail.status !== record.implementation_status) {
      throw new Error('Canonical product identity or implementation drift at ' + id);
    }
    const route = toolHref(DIRECTORY.find(item => item.slug === destination[2]));
    const pathname = route.split('?')[0];
    const binding = routes.find(item => item.path === pathname)
      ?? routes.find(item => item.path.includes(':') && item.path.split('/').length === pathname.split('/').length
        && item.path.split('/').every((part, i) => part.startsWith(':') || part === pathname.split('/')[i]));
    const sourceFiles = [...new Set([...record.source_files, ...detail.source_files])];
    const tests = [...new Set([...record.automated_test_files, ...detail.automated_test_files])];
    if (!binding?.source || !sourceFiles.length || !tests.length
      || [binding.source, ...sourceFiles, ...tests, ...detail.backend_apis, ...detail.migration_files].some(file => !existsSync(file))) {
      throw new Error('Unresolved route or file evidence for ' + id);
    }
    // A structural report must never grant acceptance, even if an input is edited.
    if (record.acceptance !== 'NOT_RUN') throw new Error('Review new acceptance evidence independently for ' + id);
    const ai = detail.backend_apis.includes('api/eyra.js');
    return {
      id, name, canonical_product_name: true, route, ui_entry: binding.source,
      project_suffix: PROJECT_DESTINATIONS.find(p => p.href === route)?.suffix ?? null,
      authentication: detail.authentication, backend_apis: detail.backend_apis,
      tables: detail.supabase_entities,
      mapped_rpcs: [...(rpc[number] || []), ...(ai ? ['reserve_eyra_usage', 'release_eyra_usage'] : [])],
      provider_dependencies: [...new Set(detail.backend_apis.flatMap(api => providers[api] || []))],
      implementation: record.implementation_status, verification: 'SOURCE_MAPPED', acceptance: record.acceptance,
      scope_and_gaps: detail.user_workflow_and_remaining_acceptance,
      blockers: detail.known_blockers, required_tests: criteria.required_evidence,
      source_files: sourceFiles, automated_test_files: tests, migration_files: detail.migration_files,
    };
  });
  const summary = { product_count: products.length, source_mapped: products.length, accepted: 0, not_run: products.length };
  const matrix = { schema_version: 2, source, overall_readiness: 'NO-GO', ...summary,
    scope: 'Source references only. Empty dependency lists mean no direct mapping recorded. Hosted, functional and scientific evidence are independent.',
    products };
  const planning = (prefix, length) => Array.from({ length }, (_, index) => ({
    id: prefix + String(index + 1).padStart(2, '0'), status: 'UNVERIFIED',
  }));
  const progress = { schema_version: 2, source, overall_readiness: 'NO-GO', ...summary,
    scope: 'Historical planning IDs are preserved. No phase is credited from structural evidence.',
    sections: planning('D', 44),
    phases: planning('P', 12) };
  const lines = ['# EYLO 77-product verification', '',
    'Source mapping only. No hosted acceptance. See [machine-readable dependencies and tests](eylo-product-readiness-matrix.json).', '',
    '| ID | Product | Host | UI entry | Implementation | Acceptance |',
    '|---|---|---|---|---|---|',
    ...products.map(p => '| ' + [p.id, p.name, p.route, p.ui_entry, p.implementation, p.acceptance].join(' | ') + ' |'),
    '', '## Coverage summary', '', 'Source mapped: ' + summary.source_mapped + '. Accepted: 0. NOT_RUN: ' + summary.not_run + '.', ''];
  const json = data => JSON.stringify(data, null, 2) + '\n';
  return { 'eylo-product-readiness-matrix.json': json(matrix), 'eylo-phase-progress.json': json(progress),
    'EYLO-77-PRODUCT-VERIFICATION.md': lines.join('\n') };
}

export async function generateDashboard(check = false) {
  for (const [file, contents] of Object.entries(await buildDashboard())) {
    if (!check) await writeFile(file, contents);
    else if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== contents) throw new Error('Stale readiness file: ' + file);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generateDashboard(process.argv.includes('--check'));
}
