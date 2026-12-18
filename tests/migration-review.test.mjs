import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { reviewMigrationPlan } from "../scripts/integration/migration-review.mjs";
const root = new URL("../supabase/", import.meta.url);
const plan = JSON.parse(
  readFileSync(new URL("migration-review-plan.json", root), "utf8"),
);
const sources = Object.fromEntries(
  readdirSync(new URL("migrations/", root))
    .filter((n) => n.endsWith(".sql"))
    .map((n) => [n, readFileSync(new URL("migrations/" + n, root), "utf8")]),
);

test("actual migration manifest accounts for every pinned file while authorizing only local replay", () => {
  const result = reviewMigrationPlan(plan, sources);
  assert.equal(result.local_plan_verified, true);
  assert.equal(result.selected_count, plan.canonical_local_order.length);
  assert.equal(result.excluded_count, plan.files.length - plan.canonical_local_order.length);
  assert.equal(result.remote_application_authorized, false);
  assert.equal(result.remote_history_verified, false);
  assert.ok(
    result.excluded.some(
      (row) =>
        row.name.includes("scheduled_monitoring") &&
        /hardcoded live/.test(row.reason),
    ),
  );
});
test("legacy duplicate version IDs and nonstandard timestamps require reconciliation rather than silent renaming", () => {
  const result = reviewMigrationPlan(plan, sources);
  assert.ok(
    result.history_risks.some((issue) =>
      issue.includes("Shared legacy version 20260803"),
    ),
  );
  assert.ok(
    result.history_risks.some((issue) =>
      issue.includes("20261110_native_video_meetings.sql"),
    ),
  );
});
test("lesson progress policy migration qualifies the progress course ID in its write check", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261129163112_learning_lesson_progress_policy_qualification.sql", import.meta.url),
    "utf8",
  );
  assert.match(source, /l\.course_id\s*=\s*learning_lesson_progress\.course_id/);
  assert.doesNotMatch(source, /l\.course_id\s*=\s*l\.course_id/);
  assert.match(source, /drop policy if exists "Users manage own lesson progress"/i);
});
test("foreign-key index migration covers every observed advisor finding", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261129163111_index_uncovered_foreign_keys.sql", import.meta.url),
    "utf8",
  );
  const expected = [
    ["eylo_file_versions_parent_owner_fk_idx", "eylo_file_versions", "file_id, user_id"],
    ["eylo_files_project_fk_idx", "eylo_files", "project_id"],
    ["learning_courses_source_note_fk_idx", "learning_courses", "source_note_id"],
    ["learning_progress_assessment_fk_idx", "learning_lesson_progress", "assessment_attempt_id"],
    ["learning_progress_lesson_course_user_fk_idx", "learning_lesson_progress", "lesson_id, course_id, user_id"],
    ["learning_lessons_course_user_fk_idx", "learning_lessons", "course_id, user_id"],
    ["learning_lessons_quiz_fk_idx", "learning_lessons", "quiz_id"],
    ["quiz_attempts_learning_lesson_fk_idx", "quiz_attempts", "learning_lesson_id"],
    ["quiz_attempts_quiz_user_fk_idx", "quiz_attempts", "quiz_id, user_id"],
    ["quiz_questions_quiz_user_fk_idx", "quiz_questions", "quiz_id, user_id"],
    ["quizzes_source_note_fk_idx", "quizzes", "source_note_id"],
    ["time_entries_life_task_fk_idx", "time_entries", "life_task_id"],
    ["time_entries_project_fk_idx", "time_entries", "project_id"],
  ];
  assert.equal(source.match(/create index if not exists/gi)?.length, expected.length);
  for (const [index, table, columns] of expected) {
    assert.match(source, new RegExp(`create index if not exists ${index}\\s+on public\\.${table} \\(${columns}\\)`, "i"));
  }
  assert.doesNotMatch(source, /drop index/i);
});
test("personal API token audit migration stores no credential material and is owner-read-only", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261128141000_eylo_api_token_events.sql", import.meta.url),
    "utf8",
  );
  assert.match(source, /create table public\.eylo_api_token_events/i);
  assert.match(source, /user_id uuid not null references auth\.users\(id\) on delete cascade/i);
  assert.match(source, /action in \('created', 'revoked'\)/i);
  assert.doesNotMatch(source, /\b(token_hash|raw_token|secret_key)\b/i);
  assert.match(source, /enable row level security/i);
  assert.match(source, /for select to authenticated using \(user_id = auth\.uid\(\)\)/i);
  assert.match(source, /revoke all on public\.eylo_api_token_events from public, anon, authenticated, service_role/i);
  assert.match(source, /grant select on public\.eylo_api_token_events to authenticated, service_role/i);
  assert.match(source, /after insert on public\.eylo_api_tokens/i);
  assert.match(source, /after update of revoked_at on public\.eylo_api_tokens/i);
});
test("provider coordination migration shares atomic leases and cache while hiding research queries", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261128145000_scholarly_provider_coordination.sql", import.meta.url),
    "utf8",
  );
  for (const table of ['scholarly_provider_state', 'scholarly_provider_leases', 'scholarly_response_cache']) {
    assert.match(source, new RegExp(`create table public\\.${table}`, 'i'));
    assert.match(source, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
  }
  for (const rpc of ['reserve_scholarly_provider_slot', 'finish_scholarly_provider_request', 'read_scholarly_provider_cache', 'write_scholarly_provider_cache']) {
    assert.match(source, new RegExp(`create function public\\.${rpc}`, 'i'));
    assert.match(source, new RegExp(`public\\.${rpc}\\([\\s\\S]*?to service_role`, 'i'));
  }
  assert.match(source, /expires_at timestamptz not null/);
  assert.match(source, /cooldown_until timestamptz not null/);
  assert.match(source, /consecutive_failures integer not null/);
  assert.match(source, /cache_key text not null check \(cache_key ~ '\^\[a-f0-9\]\{64\}\$'\)/);
  assert.match(source, /return query select false, 'deduplicated'/);
  assert.match(source, /select \* into state from public\.scholarly_provider_state[\s\S]*?for update;[\s\S]*?now_at := clock_timestamp\(\);/i);
  assert.match(source, /pg_advisory_xact_lock/);
  assert.match(source, /if cache_rows > 10000 then/);
  assert.doesNotMatch(source, /query text|research_query/i);
});
test("Auth deletion role receives only DELETE on the recursive user cascade graph", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261128152000_auth_account_cascade_privileges.sql", import.meta.url),
    "utf8",
  );
  assert.match(source, /with recursive cascade_tables/i);
  assert.match(source, /confrelid = 'auth\.users'::regclass/i);
  assert.match(source, /confdeltype = 'c'/i);
  assert.match(source, /connamespace in \('public'::regnamespace,\s*'storage'::regnamespace\)/i);
  assert.match(source, /grant delete on table %s to supabase_auth_admin/i);
  assert.match(source, /confdeltype in \('n', 'd'\)/i);
  assert.match(source, /grant update \(%s\) on table %s to supabase_auth_admin/i);
  assert.doesNotMatch(source, /grant (?:all|select|insert) on table|grant update on table/i);
});
test("Auth cascade key-read migration grants SELECT only on foreign-key columns", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261128170000_auth_account_cascade_key_reads.sql", import.meta.url),
    "utf8",
  );
  assert.match(source, /with recursive cascade_tables/i);
  assert.match(source, /confrelid = 'auth\.users'::regclass/i);
  assert.match(source, /foreign_key\.conkey/);
  assert.match(source, /grant select \(%I\) on table %s to supabase_auth_admin/i);
  assert.match(source, /grant usage on schema public, storage to supabase_auth_admin/i);
  assert.match(source, /grant select \(owner_id\) on table storage\.objects to supabase_auth_admin/i);
  assert.match(source, /owner_column\.attname = 'owner_id'/i);
  assert.doesNotMatch(source, /grant select on table|grant all|grant create/i);
});
test("Auth deletion skips only redundant project-unlink updates", () => {
  const source = readFileSync(
    new URL("../supabase/migrations/20261128180000_auth_cascade_skip_project_unlink.sql", import.meta.url),
    "utf8",
  );
  assert.equal((source.match(/if current_user = 'supabase_auth_admin' then/g) ?? []).length, 4);
  assert.equal((source.match(/security invoker/g) ?? []).length, 4);
  assert.match(source, /unlink_deleted_project_flashcard_decks/);
  assert.doesNotMatch(source, /grant (?:all|update|delete)|security definer/i);
});
test("changed SQL and new unreviewed files fail manifest verification", () => {
  const name = plan.canonical_local_order[0];
  assert.equal(
    reviewMigrationPlan(plan, {
      ...sources,
      [name]: sources[name] + "\n-- changed",
    }).local_plan_verified,
    false,
  );
  assert.equal(
    reviewMigrationPlan(plan, {
      ...sources,
      "20261114100000_unreviewed.sql": "select 1;",
    }).local_plan_verified,
    false,
  );
});
test("even a newly pinned scheduler cannot be silently added to local canonical replay", () => {
  const name = "20261114100000_dangerous.sql",
    sql = "select cron.schedule('job','* * * * *','select 1');";
  const altered = structuredClone(plan);
  altered.canonical_local_order.push(name);
  altered.files.push({
    name,
    sha256: createHash("sha256").update(sql).digest("hex"),
    classification: "canonical-local-replay",
    reason: "New proposal",
  });
  assert.ok(
    reviewMigrationPlan(altered, { ...sources, [name]: sql }).issues.some(
      (issue) => /side effects/.test(issue),
    ),
  );
});
test("duplicate/traversal replay entries and remote approval flags fail closed", () => {
  const altered = structuredClone(plan);
  altered.canonical_local_order.push(
    altered.canonical_local_order[0],
    "../outside.sql",
  );
  assert.equal(
    reviewMigrationPlan(altered, sources).local_plan_verified,
    false,
  );
  altered.remote_application_authorized = true;
  assert.equal(
    reviewMigrationPlan(altered, sources).remote_application_authorized,
    false,
  );
  assert.equal(
    reviewMigrationPlan(altered, sources).local_plan_verified,
    false,
  );
});


test("curated restoration manifest resolves every pinned SQL source before disposable replay", () => {
  const restoration = JSON.parse(readFileSync(new URL("legacy-workspace-restoration-plan.json", root), "utf8"));
  const names = restoration.migrations.map(row => row.file);
  assert.equal(new Set(names).size, names.length);
  for (const row of restoration.migrations) {
    assert.ok(Object.hasOwn(sources, row.file), "Missing restoration source: " + row.file);
    assert.equal(createHash("sha256").update(sources[row.file]).digest("hex"), row.sha256, row.file);
    assert.ok(plan.canonical_local_order.includes(row.file), "Unreviewed restoration source: " + row.file);
  }
});

test("remaining foreign-key indexes are additive and precede peer review hardening in canonical replay", () => {
  const name = "20261204073400_cover_remaining_foreign_keys.sql";
  const expected = [
    [
      "eyra_agent_actions_run_user_fk_idx",
      "eyra_agent_actions",
      "run_id, user_id"
    ],
    [
      "eyra_messages_conversation_user_fk_idx",
      "eyra_messages",
      "conversation_id, user_id"
    ],
    [
      "grant_applications_saved_opportunity_user_fk_idx",
      "grant_applications",
      "saved_opportunity_id, user_id"
    ],
    [
      "grant_applications_project_user_fk_idx",
      "grant_applications",
      "project_id, user_id"
    ],
    [
      "meeting_participants_invited_by_fk_idx",
      "meeting_participants",
      "invited_by"
    ]
  ];
  const source = sources[name];
  const foreignKeyIndex = plan.canonical_local_order.indexOf(name);
  const peerReviewIndex = plan.canonical_local_order.indexOf("20261204150000_peer_review_authorization_and_revisions.sql");
  assert.ok(foreignKeyIndex < peerReviewIndex);
  assert.equal(peerReviewIndex + 1, plan.canonical_local_order.indexOf("20261204170000_personalized_onboarding_goals.sql"));
  assert.equal(plan.files.find(row => row.name === name).sha256, createHash("sha256").update(source).digest("hex"));
  const statements = source.replace(/^--.*$/gm, "").split(";").map(s => s.trim().replace(/\s+/g, " ")).filter(Boolean);
  assert.deepEqual(statements, expected.map(([index, table, columns]) =>
    `create index if not exists ${index} on public.${table} (${columns})`));
});


test("malformed migration evidence returns a fail-closed report without coercing filenames or reasons", () => {
  for (const row of [null, 42, [], { ...plan.files[0], name: [plan.files[0].name] },
    { ...plan.files[0], reason: "   " }, { ...plan.files[0], reason: { reviewed: true } }]) {
    const altered = structuredClone(plan);
    altered.files[0] = row;
    const result = reviewMigrationPlan(altered, sources);
    assert.equal(result.local_plan_verified, false);
    assert.equal(result.remote_application_authorized, false);
    assert.equal(result.remote_history_verified, false);
  }
  for (const inventory of [null, [], 42, "not an inventory"]) {
    assert.equal(reviewMigrationPlan(plan, inventory).local_plan_verified, false);
  }
  const altered = structuredClone(plan);
  altered.canonical_local_order[0] = [altered.canonical_local_order[0]];
  assert.equal(reviewMigrationPlan(altered, sources).local_plan_verified, false);
  const name = plan.canonical_local_order[0];
  const malformed = { ...sources, [name]: [sources[name]] };
  assert.equal(reviewMigrationPlan(plan, malformed).local_plan_verified, false);
});
