// Public CI logs must never contain database messages, SQL, or credentials.
// Emit only fixed labels and allowlisted SQLSTATE codes, not source text.
import { createInterface } from 'node:readline';
const states = new Set(['23502','23503','23505','23514','42501','40001','42P01','42703','42883','22012','P0001','XX000']);
const counts = new Map();
let migrationCount = 0;
let lastMigration = '';
let acceptanceCount = 0;
let lastDatabaseStage = '';
let safeFunctionContext = '';
const databaseStages = new Set([
  'complete-products-start', 'onboarding-start', 'onboarding-complete',
  'habit-delete-start', 'habit-delete-complete', 'collaboration-complete',
  'workbench-complete', 'developer-api-start', 'developer-api-complete',
  'community-complete', 'complete-products-complete', 'habit-delete-owner-start',
  'habit-delete-owner-complete', 'workspace-fk-index-check', 'complete-products-runner-start',
  'workflow-budget-start', 'workflow-budget-complete', 'community-delete-start',
  'habit-race-start', 'habit-race-complete', 'backend-contract-start', 'backend-contract-complete',
]);
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  const stage = line.match(/^DATABASE_STAGE: ([a-z-]+)$/);
  if (stage && databaseStages.has(stage[1])) {
    lastDatabaseStage = stage[1];
    continue;
  }
  const context = line.match(/CONTEXT: PL\/pgSQL function (?:public|private)\.(delete_life_habit_series|save_onboarding_life_goal|complete_recurring_life_task|consume_product_action_budget|run_project_task_workflow|eylo_publish_budget)\([^\r\n)]*\) line (\d+) at (SQL statement|RETURN)/);
  if (context) safeFunctionContext = `${context[1]} line ${context[2]} at ${context[3]}`;
  const migration = line.match(/^APPLIED locally: ([A-Za-z0-9_.-]+)$/);
  if (migration) {
    migrationCount += 1;
    lastMigration = migration[1];
    continue;
  }
  if (line.startsWith('PASS: ')) {
    acceptanceCount += 1;
    continue;
  }
  if (!/error|constraint|foreign key|deleting user|auth\.users/i.test(line)) continue;
  const match = line.match(/\bSQLSTATE\s*[:=]?\s*([0-9A-Z]{5})\b/i) || line.match(/\bERROR:\s+([0-9A-Z]{5}):/);
  const code = match?.[1]?.toUpperCase();
  const label = states.has(code) ? `SQLSTATE ${code}` : 'unclassified error context';
  counts.set(label, (counts.get(label) || 0) + 1);
}
console.log('Disposable Auth/PostgreSQL diagnostics (metadata only):');
if (migrationCount) console.log(`Migrations applied before failure: ${migrationCount}; last: ${lastMigration}`);
if (acceptanceCount) console.log(`Completed database acceptance sections: ${acceptanceCount}`);
if (lastDatabaseStage) console.log(`Last database stage reached: ${lastDatabaseStage}`);
if (safeFunctionContext) console.log(`Known SQL function failure context: ${safeFunctionContext}`);
if (!counts.size) console.log('No matching error context.');
for (const [label, count] of [...counts].sort()) console.log(`${label}: ${count}`);
