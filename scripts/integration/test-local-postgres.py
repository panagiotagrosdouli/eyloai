"""Exercise workspace SQL on disposable PostgreSQL, never on a remote database.

Auth identity and Storage metadata are minimal local compatibility fixtures.
This checks actual PostgreSQL policies/triggers, not Supabase Auth/Storage services.
"""
import os
import json
import hashlib
import re
from pathlib import Path
import shutil
import subprocess
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from backend_contract_upgrade import verify_backend_upgrade

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
ENV = {k: v for k, v in os.environ.items() if k not in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH')}
NAME = 'eylo-sql-test-' + uuid.uuid4().hex[:10]
# Docker Official Images postgres:17.6-bookworm multi-platform index digest.
IMAGE_DIGEST = 'sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3'
IMAGE = 'docker.io/library/postgres@' + IMAGE_DIGEST
MIRROR_IMAGE = 'public.ecr.aws/docker/library/postgres@' + IMAGE_DIGEST
if shutil.which(DOCKER[0]) is None:
    raise SystemExit('Disposable PostgreSQL tests require Docker; no database was started.')
# One reviewed manifest drives the actual local replay and read-only safety audit.
MIGRATIONS = json.loads((ROOT / 'supabase/migration-review-plan.json').read_text())['canonical_local_order']
PLAN_REVIEW = json.loads(subprocess.check_output(
    ['node', str(ROOT / 'scripts/review-migration-plan.mjs')], cwd=ROOT, text=True,
))
if not PLAN_REVIEW['local_plan_verified'] or PLAN_REVIEW['remote_application_authorized']:
    raise RuntimeError('Canonical local migration plan was not verified; no database was started.')
BOOTSTRAP = '''
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
create schema auth;
create table auth.users (id uuid primary key, raw_app_meta_data jsonb not null default '{}'::jsonb, banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant execute on function auth.jwt() to authenticated,service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, delete on storage.objects to authenticated;
create function storage.foldername(text) returns text[] language sql immutable as
$$ select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1] $$;
'''

def run(*args, **kwargs):
    return subprocess.run([*DOCKER, *args], env=ENV, check=True, **kwargs)

def select_postgres_image():
    """Use only the reviewed image digest; alternate registry only on throttling."""
    for image in (IMAGE, MIRROR_IMAGE):
        cached = subprocess.run([*DOCKER, 'image', 'inspect', image], env=ENV,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if cached.returncode == 0:
            return image
        pull = subprocess.run([*DOCKER, 'pull', image], env=ENV,
                              stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        if pull.returncode == 0:
            return image
        throttled = re.search(r'^\s*(?:docker:\s*)?Error response from daemon:.*(?:toomanyrequests|too many requests)',
                              pull.stderr, flags=re.IGNORECASE | re.MULTILINE)
        if throttled:
            print('Error response from daemon: too many requests', flush=True)
        if not throttled or image == MIRROR_IMAGE:
            stage = 'image-pull-mirror' if image == MIRROR_IMAGE else 'image-pull-primary'
            print('LOCAL_POSTGRES_STARTUP_FAILURE: ' + stage, flush=True)
            raise subprocess.CalledProcessError(pull.returncode, pull.args)
    raise RuntimeError('No verified disposable PostgreSQL image available')


def sql(text):
    run('exec', '-i', NAME, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-q', input=text, text=True)

def sql_database(database, text):
    result = subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres', '-d', database,
        '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-q', '-A', '-t', '-F', '|'], env=ENV, check=True,
        input=text, text=True, capture_output=True)
    return result.stdout.strip()

def verify_scholarly_recovery_atomicity_and_restore():
    migration_name = '20261128145000_scholarly_provider_coordination.sql'
    review_plan = json.loads((ROOT / 'supabase/migration-review-plan.json').read_text())
    candidate = next((row for row in review_plan['files'] if row['name'] == migration_name), None)
    if review_plan.get('remote_application_authorized') is not False or candidate is None:
        raise RuntimeError('The scholarly migration is not pinned for disposable-only acceptance.')
    recovery_manifest = json.loads((ROOT / 'docs/release/manifests/scholarly-provider-coordination.json').read_text())
    manifest_candidate = recovery_manifest.get('migration', {})
    if recovery_manifest.get('production_ddl_authorized') is not False \
            or manifest_candidate.get('file') != migration_name \
            or manifest_candidate.get('version') != '20261128145000' \
            or manifest_candidate.get('sha256') != candidate.get('sha256'):
        raise RuntimeError('The recovery manifest and local-only migration review plan must pin the same migration.')
    source = ROOT / 'supabase/migrations' / migration_name
    migration = source.read_text()
    if hashlib.sha256(source.read_bytes()).hexdigest() != candidate['sha256']:
        raise RuntimeError('The scholarly coordination migration does not match the reviewed SHA-256.')
    if 'commit;' in migration.lower():
        raise RuntimeError('The migration cannot be rollback-tested as a single transaction.')

    atomicity_db = 'eylo_coordination_atomicity'
    restore_db = 'eylo_coordination_restore'
    subprocess.run([*DOCKER, 'exec', NAME, 'createdb', '-U', 'postgres', atomicity_db], env=ENV, check=True)
    sql_database(atomicity_db, '''
      create schema supabase_migrations;
      create table supabase_migrations.schema_migrations(version text primary key, name text not null);
    ''')
    interrupted = f"""
    begin;
    {migration}
    insert into supabase_migrations.schema_migrations(version,name)
      values ('20261128145000','scholarly_provider_coordination');
    select 1 / 0;
    commit;
    """
    failed = subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres', '-d', atomicity_db,
        '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-q'], env=ENV, input=interrupted, text=True, capture_output=True)
    if failed.returncode == 0 or 'division by zero' not in failed.stderr.lower():
        raise AssertionError('The injected migration interruption did not fail at the expected point.')
    after_interruption = sql_database(atomicity_db, """
      select count(*) from pg_class where relnamespace='public'::regnamespace
        and relname = any(array['scholarly_provider_state','scholarly_provider_leases','scholarly_response_cache']);
      select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
        and p.proname = any(array['reserve_scholarly_provider_slot','finish_scholarly_provider_request','read_scholarly_provider_cache','write_scholarly_provider_cache']);
      select count(*) from supabase_migrations.schema_migrations where version='20261128145000';
    """).splitlines()
    if after_interruption != ['0', '0', '0']:
        raise AssertionError('Interrupted migration left schema objects or a migration-history row: ' + repr(after_interruption))

    sql_database(atomicity_db, f"begin;\n{migration}\ninsert into supabase_migrations.schema_migrations(version,name) values ('20261128145000','scholarly_provider_coordination');\ncommit;")
    preflight_sql = (ROOT / 'supabase/recovery/scholarly_provider_coordination_preflight.sql').read_text()
    report = json.loads(sql_database(atomicity_db, preflight_sql))
    if report['overall'] != 'RECORDED_REVIEW_FUNCTION_BODIES_AND_CATALOG_CONTRACTS':
        raise AssertionError('Exact-version postflight failed: ' + str(report['overall']))
    if len(report['table_objects']) != 3 or len(report['rpc_objects']) != 4:
        raise AssertionError('The recovered schema does not contain all expected tables and RPCs.')

    sql_database(atomicity_db, "set role service_role; select public.write_scholarly_provider_cache(repeat('f',64),'crossref','{\"synthetic\":true}','application/json',300); reset role;")
    backup = subprocess.check_output([*DOCKER, 'exec', NAME, 'pg_dump', '-U', 'postgres', '-Fc', atomicity_db], env=ENV)
    subprocess.run([*DOCKER, 'exec', NAME, 'createdb', '-U', 'postgres', '-T', 'template0', restore_db], env=ENV, check=True)
    subprocess.run([*DOCKER, 'exec', '-i', NAME, 'pg_restore', '-U', 'postgres', '-d', restore_db],
        env=ENV, input=backup, check=True, stdout=subprocess.DEVNULL)
    restored = sql_database(restore_db, """
      set role service_role;
      select body from public.read_scholarly_provider_cache(repeat('f',64));
      reset role;
      select count(*) from supabase_migrations.schema_migrations where version='20261128145000';
    """).splitlines()
    if restored != ['{\"synthetic\":true}', '1']:
        raise AssertionError('Disposable backup restore lost the synthetic cache record or exact migration version: ' + repr(restored))
    print('PASS: exact migration SHA/version, interrupted-transaction rollback, read-only postflight, and synthetic database backup/restore.', flush=True)

try:
    try:
        image = select_postgres_image()
    except subprocess.CalledProcessError:
        print('LOCAL_POSTGRES_STARTUP_FAILURE: docker-start', flush=True)
        raise
    try:
        run('run', '--pull=never', '-d', '--name', NAME, '--network', 'none', '--tmpfs', '/var/lib/postgresql/data',
            '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', image, stdout=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        print('LOCAL_POSTGRES_STARTUP_FAILURE: container-run', flush=True)
        print('LOCAL_POSTGRES_STARTUP_FAILURE: docker-start', flush=True)
        raise
    ready = False
    for _ in range(100):
        # The image starts a temporary socket-only server during initialization.
        # TCP becomes ready only after that server exits and the final server starts.
        result = subprocess.run([*DOCKER, 'exec', NAME, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], env=ENV, capture_output=True)
        if result.returncode == 0:
            ready = True
            break
        time.sleep(0.2)
    if not ready:
        print('LOCAL_POSTGRES_STARTUP_FAILURE: postgres-readiness', flush=True)
        raise RuntimeError('Disposable PostgreSQL did not become ready')
    sql(BOOTSTRAP)
    verify_scholarly_recovery_atomicity_and_restore()
    bundle_replay = os.environ.get('EYLO_SQL_RESTORATION_BUNDLE') == '1'
    legacy_replay = bundle_replay or os.environ.get('EYLO_SQL_LEGACY_SCHEMA') == '1'
    if legacy_replay:
        sql((ROOT / 'tests/integration/legacy-schema-bootstrap.sql').read_text())
    if bundle_replay:
        import hashlib
        repair = json.loads((ROOT / 'supabase/legacy-workspace-restoration-plan.json').read_text())
        if repair['project_ref'] != 'kbzjngpzxpniaumlupaa':
            raise RuntimeError('Unexpected restoration target identity')
        bridge = (ROOT / 'supabase/migrations' / repair['bridge_applied_separately']).read_text()
        sql(bridge)
        sql((ROOT / 'tests/integration/legacy-schema-postgres.sql').read_text())
        # These already exist in the observed live database. Emulate them locally
        # without replaying the incompatible historical core migration.
        for existing in ['20261115191510_workspace_timestamp_support.sql', '20260803_eylo_monitoring_entities.sql', '20260811053718_production_billing_entitlements.sql', '20261113113010_shared_discovery_quota.sql']:
            sql((ROOT / 'supabase/migrations' / existing).read_text())
        for row in repair['migrations']:
            source = ROOT / 'supabase/migrations' / row['file']
            if source.name != row['file'] or hashlib.sha256(source.read_bytes()).hexdigest() != row['sha256']:
                raise RuntimeError('Unreviewed restoration source: ' + row['file'])
            sql(source.read_text())
            print('RESTORATION source applied locally:', row['file'], flush=True)
        recovery = json.loads((ROOT / 'docs/release/manifests/scholarly-provider-production-recovery-2026-11-28.json').read_text())
        coordination = next((row for row in recovery['candidate_migrations'] if row['file'] == '20261128145000_scholarly_provider_coordination.sql'), None)
        if recovery.get('production_application_authorized') is not False or coordination is None:
            raise RuntimeError('Pinned scholarly coordination recovery candidate is missing or not explicitly non-production.')
        source = ROOT / 'supabase/migrations' / coordination['file']
        if hashlib.sha256(source.read_bytes()).hexdigest() != coordination['sha256']:
            raise RuntimeError('Pinned scholarly coordination migration fingerprint changed.')
        sql(source.read_text())
        print('RECOVERY candidate applied locally from the SHA-pinned read-only manifest:', coordination['file'], flush=True)
    else:
        for name in MIGRATIONS:
            if not legacy_replay and name == '20261130100000_atomic_workflows.sql':
                # Clone the real pre-contract schema; the main fixture remains untouched.
                clone = 'eylo_backend_upgrade'
                run('exec', NAME, 'createdb', '-U', 'postgres', '--maintenance-db=template1',
                    '-T', 'postgres', clone)
                verify_backend_upgrade(ROOT, MIGRATIONS[MIGRATIONS.index(name):],
                                       lambda statement: sql_database(clone, statement))
                run('exec', NAME, 'dropdb', '-U', 'postgres', clone)
            migration = (ROOT / 'supabase/migrations' / name).read_text()
            # Exercise the twelve recent launch migrations as atomic transactions
            # on the disposable database. Do not change historical replay semantics.
            if name >= '20261130100000' and name <= '20261204210000':
                sql('begin;\n' + migration + '\ncommit;')
            else:
                sql(migration)
            print('APPLIED locally:', name, flush=True)
            if legacy_replay and name.endswith('_bridge_legacy_workspace_schema.sql'):
                sql((ROOT / 'supabase/migrations' / name).read_text())  # Idempotent replay preserves rows.
                sql((ROOT / 'tests/integration/legacy-schema-postgres.sql').read_text())
                print('PASS: legacy content/timestamps/trigger states preserved, bidirectional writes, canonical profile upsert and unchanged RLS isolation.', flush=True)
        sql((ROOT / 'tests/integration/membership-peer-cascade-postgres.sql').read_text())
        sql((ROOT / 'tests/integration/workspace-foreign-key-indexes-postgres.sql').read_text())
        print('PASS: thirteen valid workspace foreign-key covering indexes with exact ordered keys.', flush=True)
        sql((ROOT / 'tests/integration/remaining-foreign-key-indexes-postgres.sql').read_text())
        sql((ROOT / 'supabase/migrations/20261204073400_cover_remaining_foreign_keys.sql').read_text())
        sql((ROOT / 'tests/integration/remaining-foreign-key-indexes-postgres.sql').read_text())
        print('PASS: five valid foreign-key covering indexes with exact ordered keys, including idempotent replay.', flush=True)
        sql("alter table storage.objects alter column owner_id type uuid using nullif(owner_id, '')::uuid; alter table storage.objects add constraint storage_objects_owner_auth_user_fk foreign key (owner_id) references auth.users(id) on delete set null;")
        sql((ROOT / 'supabase/migrations/20261128152000_auth_account_cascade_privileges.sql').read_text())
        sql((ROOT / 'supabase/migrations/20261128170000_auth_account_cascade_key_reads.sql').read_text())
        sql((ROOT / 'tests/integration/account-deletion-auth-privileges-postgres.sql').read_text())
        print('PASS: Auth cascade role has only graph-scoped DELETE and FK-column UPDATE privileges, including Storage owner metadata.', flush=True)
    sql((ROOT / 'tests/integration/workspace-postgres.sql').read_text())
    if not bundle_replay:
        sql((ROOT / 'tests/integration/analytics-postgres.sql').read_text())
        print('PASS: analytics personal and institution scope, suspended member isolation and client membership denial.', flush=True)
    sql((ROOT / 'tests/integration/learning-time-postgres.sql').read_text())
    sql((ROOT / 'tests/integration/timer-pauses-postgres.sql').read_text())
    print('PASS: persisted timer pause/resume/stop, revisions, stale writes, duplicate active prevention, pause validation and outsider/anonymous denial.', flush=True)
    sql((ROOT / 'tests/integration/discovery-quota-postgres.sql').read_text())
    sql((ROOT / 'tests/integration/scholarly-provider-coordination-postgres.sql').read_text())
    print('PASS: provider cache, RLS/all direct grants, exact RPC signatures, lease rate limiting/deduplication, 429 cooldown and client-role denial.', flush=True)
    sql((ROOT / 'tests/integration/funding-postgres.sql').read_text())
    sql((ROOT / 'tests/integration/eyra-conversations-postgres.sql').read_text())
    if not bundle_replay:
        sql((ROOT / 'tests/integration/eyra-memory-postgres.sql').read_text())
        print('PASS: consent-gated EYRA memory owner isolation, provenance, expiry and revocation.', flush=True)
    else:
        print('NOT ACTIVATED: EYRA memory schema is absent from the pinned curated restoration bundle.', flush=True)
    if not bundle_replay:
        sql((ROOT / 'tests/integration/eyra-run-ledger-postgres.sql').read_text())
        print('PASS: EYRA durable run/action ledger owner RLS, once-only identity, client write denial and lifecycle CAS.', flush=True)
    else:
        print('NOT ACTIVATED: EYRA agent ledger is absent from the intentionally curated restoration bundle.', flush=True)
    sql((ROOT / 'tests/integration/research-records-postgres.sql').read_text())
    print('PASS: project research journal, experiments and publications roundtrip, preserve unrelated data, reject stale saves and deny outsider reads/writes/deletes.', flush=True)
    sql((ROOT / 'tests/integration/planning-documents-postgres.sql').read_text())
    print('PASS: research budget and thesis canonical project/Note persistence, unrelated-data preservation, stale-save rejection and outsider isolation.', flush=True)
    sql((ROOT / 'tests/integration/complete-products-postgres.sql').read_text())
    print('PASS: new product canonical actions/replays, team consent/role revocation, peer review privacy, feedback trusted-role checks, personal token scopes and publishing budgets.', flush=True)
    if not bundle_replay:
        supervision_request_id = str(uuid.uuid4())
        def concurrent_supervision_submission(_request):
            statement = f"""
            begin;
            set local role authenticated;
            set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
            select public.submit_supervision_snapshot('{supervision_request_id}', '00000000-0000-0000-0000-000000000002', 'Concurrent retry fixture', 'Same exact manuscript content')->>'id';
            select pg_sleep(0.4);
            commit;
            """
            result = subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
                env=ENV, input=statement, text=True, capture_output=True, timeout=30)
            if result.returncode != 0:
                raise RuntimeError('Concurrent supervision retry failed: ' + result.stderr[-1000:])
            return next((line for line in result.stdout.splitlines() if len(line) == 36), '')
        with ThreadPoolExecutor(max_workers=2) as pool:
            submission_ids = list(pool.map(concurrent_supervision_submission, [1, 2]))
        saved_submissions = sql_database('postgres', f"select count(*) || '|' || count(distinct id) from public.eylo_peer_submissions where user_id='00000000-0000-0000-0000-000000000001' and request_id='{supervision_request_id}'")
        if not submission_ids[0] or submission_ids[0] != submission_ids[1] or saved_submissions != '1|1':
            raise AssertionError('Concurrent supervision retries did not return one snapshot identity: ' + repr((submission_ids, saved_submissions)))
        print('PASS: two concurrent supervision retries return the same saved snapshot ID and persist one row.', flush=True)
        onboarding_title = 'Concurrent onboarding goal ' + uuid.uuid4().hex
        def concurrent_onboarding_goal(_request):
            statement = f"""
            begin;
            set local role authenticated;
            set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
            select (public.save_onboarding_life_goal('00000000-0000-0000-0000-000000000001', '{onboarding_title}', 'research')->>'id');
            select pg_sleep(0.4);
            commit;
            """
            result = subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
                env=ENV, input=statement, text=True, capture_output=True, timeout=30)
            if result.returncode != 0:
                raise RuntimeError('Concurrent onboarding RPC failed: ' + result.stderr[-1000:])
            return next((line for line in result.stdout.splitlines() if len(line) == 36), '')
        with ThreadPoolExecutor(max_workers=2) as pool:
            onboarding_ids = list(pool.map(concurrent_onboarding_goal, [1, 2]))
        saved_goals = sql_database('postgres', f"select count(*) || '|' || count(distinct id) from public.life_goals where user_id='00000000-0000-0000-0000-000000000001' and data->>'title'='{onboarding_title}'")
        if not onboarding_ids[0] or onboarding_ids[0] != onboarding_ids[1] or saved_goals != '1|1':
            raise AssertionError('Concurrent onboarding retries did not return one canonical goal identity: ' + repr((onboarding_ids, saved_goals)))
        print('PASS: two concurrent authenticated onboarding retries return one owner-bound LifeGoal ID and persist one row.', flush=True)
    if not bundle_replay:
        # Separate psql processes race against the same committed revision counter.
        # The accepted connection was created by complete-products-postgres.sql.
        def concurrent_supervision_revision(title, leader):
            # Leader observes the follower actually blocked on its transaction
            # before committing. A scheduling delay cannot satisfy this test.
            app = 'eylo-supervision-' + ('leader-' if leader else 'follower-') + title.split()[-1]
            peer = 'eylo-supervision-follower-' + title.split()[-1]
            overlap = f"""
            reset role;
            do $overlap$
            declare deadline timestamptz := clock_timestamp() + interval '10 seconds';
            begin
              loop
                perform pg_stat_clear_snapshot();
                if exists(select 1 from pg_stat_activity
                  where application_name='{peer}'
                    and pg_backend_pid()=any(pg_blocking_pids(pid))) then
                  exit;
                end if;
                if clock_timestamp() >= deadline then
                  raise exception 'Follower did not block on leader transaction';
                end if;
                perform pg_sleep(0.05);
              end loop;
            end $overlap$;
            select 'OVERLAP_CONFIRMED';
            """ if leader else ''
            statement = f"""
            set application_name = '{app}';
            begin;
            set local role authenticated;
            set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
            set local lock_timeout = '15s';
            insert into public.eylo_peer_submissions(user_id,reviewer_id,title,content)
            values(auth.uid(),'00000000-0000-0000-0000-000000000002',
                   'EYLO Supervision · v1 · {title}','Concurrent disposable revision');
            {overlap}
            commit;
            """
            return subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres',
                '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'],
                env=ENV, input=statement, text=True, capture_output=True, timeout=30)
        for race_round in range(3):
            title = 'Disposable supervision race ' + uuid.uuid4().hex
            leader_name = 'eylo-supervision-leader-' + title.split()[-1]
            with ThreadPoolExecutor(max_workers=2) as pool:
                leader = pool.submit(concurrent_supervision_revision, title, True)
                deadline = time.monotonic() + 8
                while True:
                    observed = subprocess.check_output([*DOCKER, 'exec', NAME, 'psql', '-X', '-U', 'postgres',
                        '-qAt', '-v', 'ON_ERROR_STOP=1', '-c',
                        f"select count(*) from pg_stat_activity where application_name='{leader_name}' and wait_event='PgSleep'"],
                        env=ENV, text=True, timeout=5).strip()
                    if observed == '1':
                        break
                    if leader.done() or time.monotonic() >= deadline:
                        raise AssertionError('Supervision leader did not reach transaction synchronization')
                    time.sleep(0.05)
                follower = pool.submit(concurrent_supervision_revision, title, False)
                results = [leader.result(), follower.result()]
            if 'OVERLAP_CONFIRMED' not in results[0].stdout.splitlines():
                raise AssertionError('PostgreSQL blocking relationship was not observed')
            winners = [result for result in results if result.returncode == 0]
            stale = [result for result in results if result.returncode != 0 and '40001:' in result.stderr]
            if len(winners) != 1 or len(stale) != 1:
                raise AssertionError('Expected exactly one successful supervision revision and one SQLSTATE 40001 rejection')
            sql(f"""
            do $race$ begin
              if (select count(*) from public.eylo_peer_submissions
                where user_id='00000000-0000-0000-0000-000000000001'
                  and reviewer_id='00000000-0000-0000-0000-000000000002'
                  and title='EYLO Supervision · v1 · {title}') <> 1
              or (select last_version from private.eylo_supervision_revision_counters
                where author_id='00000000-0000-0000-0000-000000000001'
                  and reviewer_id='00000000-0000-0000-0000-000000000002'
                  and manuscript_key=lower('{title}')) is distinct from 1 then
                raise exception 'Concurrent supervision reservation persisted incorrect rows';
              end if;
            end $race$;
            delete from public.eylo_peer_submissions where title='EYLO Supervision · v1 · {title}';
            delete from private.eylo_supervision_revision_counters where manuscript_key=lower('{title}');
            """)
        print('PASS: independent supervision revision sessions commit exactly one revision and reject one stale request in three rounds.', flush=True)
    if not bundle_replay:
        sql((ROOT / 'tests/integration/billing-entitlements-postgres.sql').read_text())
        print('PASS: Stripe entitlement owner binding, duplicate/stale events, checkout replacement, service-role RPC access, and out-of-order cancellation replay.', flush=True)
        sql((ROOT / 'tests/integration/api-token-events-postgres.sql').read_text())
        print('PASS: personal API token creation/revocation audit persistence, owner isolation, no credential fields and client write denial.', flush=True)
    sql((ROOT / 'tests/integration/research-catalog-postgres.sql').read_text())
    print('PASS: Research Data Lab catalog metadata bounds, fingerprint uniqueness, anonymous denial and two-account RLS isolation.', flush=True)
    if not bundle_replay:
        sql((ROOT / 'tests/integration/account-deletion-postgres.sql').read_text())
        print('PASS: private deletion lifecycle, stale-token lockdown, service-only leases, Storage ordering, Auth cascades and other-author manuscript preservation; no hosted file bytes.', flush=True)
    else:
        print('NOT ACTIVATED: account deletion lifecycle intentionally excluded from restoration.', flush=True)
    if not bundle_replay:
        sql((ROOT / 'tests/integration/authorization-hardening-postgres.sql').read_text())
        sql((ROOT / 'tests/integration/shared-documents-postgres.sql').read_text())
        print('PASS: owner-only team management, no invite rejoin, account lock inside elevated functions, no client TRUNCATE.', flush=True)
    export_tables = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
        "import { WORKSPACE_EXPORT_TABLES } from './src/lib/workspace-export.mjs'; process.stdout.write(JSON.stringify(WORKSPACE_EXPORT_TABLES));"], cwd=ROOT, text=True))
    if any(not isinstance(table, str) or not table.isidentifier() for table in export_tables):
        raise AssertionError('Export registry contains an invalid table identifier')
    private_tables = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
        "import { PRIVATE_WORKSPACE_EXPORT_TABLES } from './src/lib/workspace-export.mjs'; process.stdout.write(JSON.stringify(PRIVATE_WORKSPACE_EXPORT_TABLES));"], cwd=ROOT, text=True))
    if bundle_replay:
        # The read-only hosted snapshot predates this additive table; canonical
        # replay verifies it separately in its own migration-specific fixture.
        restoration_excluded_tables = {
            'eylo_api_token_events', 'eyra_memory_preferences', 'eyra_memories',
            'shared_documents', 'shared_document_members',
            'shared_document_versions', 'shared_document_comments',
        }
        export_tables = [table for table in export_tables if table not in restoration_excluded_tables]
        private_tables = [table for table in private_tables if table not in restoration_excluded_tables]
    private_list = ','.join("'" + table + "'" for table in private_tables)
    export_list = ','.join("'" + table + "'" for table in export_tables)
    sql("""
    set role authenticated;
    set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
    do $$ declare target text; exposed bigint; secured boolean; key_column text; begin
      foreach target in array array[""" + export_list + """] loop
        select relrowsecurity into secured from pg_class where oid=('public.'||target)::regclass;
        if secured is distinct from true then raise exception 'Export table lacks RLS: %', target; end if;
        select a.attname into key_column
           from pg_catalog.pg_constraint c
           join pg_catalog.pg_attribute a
             on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
           where c.conrelid = ('public.'||target)::regclass and c.contype = 'p';
         if key_column is null then raise exception 'Export table lacks primary key: %', target; end if;
         execute format('select * from public.%I where user_id=auth.uid() order by %I limit 1', target, key_column);
        if target = any(array[""" + private_list + """]) then
          execute format('select count(*) from public.%I where user_id is distinct from auth.uid()',target) into exposed;
          if exposed != 0 then raise exception 'Foreign rows exposed in private export collection: %',target; end if;
        end if;
      end loop;
    end $$;
    reset role;
    """)
    print(f'PASS: all {len(export_tables)} export collections exist with RLS and authenticated owner-scoped reads; private-table foreign denial and collaboration-specific permissions tested separately; empty scopes do not establish isolation.', flush=True)
    print('PASS: disposable PostgreSQL EYRA owner RLS, message constraints, pagination, versioning and cascade deletion.', flush=True)
    version = subprocess.check_output([*DOCKER, 'exec', NAME, 'psql', '-U', 'postgres', '-Atc',
        "select updated_date from projects where id = '10000000-0000-0000-0000-000000000001'"], env=ENV, text=True).strip()

    def concurrent_save(writer):
        statement = f"""
        set role authenticated;
        set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
        with changed as (
          update projects set data = data || '{{"concurrency_writer":"{writer}"}}'::jsonb
          where id = '10000000-0000-0000-0000-000000000001' and updated_date = '{version}'::timestamptz
          returning id
        ) select count(*) from changed;
        """
        return subprocess.check_output([*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
            env=ENV, input=statement, text=True).strip()

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(concurrent_save, ['session-a', 'session-b']))
    if sorted(outcomes) != ['0', '1']:
        raise AssertionError('Expected one successful concurrent save and one stale conflict: ' + repr(outcomes))
    print('PASS: two independent PostgreSQL sessions competing on one project version return one save and one conflict.', flush=True)
    def concurrent_quota(_request):
        return subprocess.check_output([*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], env=ENV,
            input="set role service_role; select allowed from consume_discovery_rate_limit(repeat('c',64),1,600);", text=True).strip()
    with ThreadPoolExecutor(max_workers=2) as pool:
        quota_outcomes = list(pool.map(concurrent_quota, [1,2]))
    if sorted(quota_outcomes) != ['f', 't']:
        raise AssertionError('Shared quota did not enforce one allowed request atomically: ' + repr(quota_outcomes))
    print('PASS: two independent PostgreSQL quota sessions allow exactly one request at a limit of one.', flush=True)
    def concurrent_provider_slot(cache_key):
        statement = f"set role service_role; select status from public.reserve_scholarly_provider_slot('arxiv','{cache_key * 64}',0,1,45);"
        return subprocess.check_output([*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
            env=ENV, input=statement, text=True).strip()
    with ThreadPoolExecutor(max_workers=2) as pool:
        provider_slot_outcomes = list(pool.map(concurrent_provider_slot, ['a', 'b']))
    if sorted(provider_slot_outcomes) != ['acquired', 'concurrency_limited']:
        raise AssertionError('Shared provider coordination did not serialize competing leases: ' + repr(provider_slot_outcomes))
    print('PASS: two independent provider requests produce one lease and one concurrency limit.', flush=True)
    def concurrent_snapshot(_request):
        statement = """
        begin;
        set local role authenticated;
        set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
        select (public.save_eyra_conversation_snapshot('Concurrent retry','[{"role":"user","text":"One snapshot","sources":[]}]','60000000-0000-4000-8000-000000000021')).id;
        select pg_sleep(0.3);
        commit;
        """
        return subprocess.check_output([*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], env=ENV, input=statement, text=True).strip()
    for _race_round in range(3):
        with ThreadPoolExecutor(max_workers=2) as pool:
            snapshot_outcomes = list(pool.map(concurrent_snapshot, [1, 2]))
        if snapshot_outcomes != ['60000000-0000-4000-8000-000000000021'] * 2:
            raise AssertionError('Concurrent snapshot retries did not return the same identity: ' + repr(snapshot_outcomes))
        sql("do $$ begin if (select count(*) from eyra_messages where conversation_id='60000000-0000-4000-8000-000000000021') != 1 then raise exception 'Duplicate snapshot messages'; end if; end $$;")
        sql("delete from eyra_conversations where id='60000000-0000-4000-8000-000000000021';")
    print('PASS: two independent PostgreSQL snapshot retries return the same ID and persist exactly one message (three overlapping transaction rounds).', flush=True)
    if not bundle_replay:
        # Two independent service transactions must never reserve the same
        # signed approval or its action twice. This is disposable local SQL
        # verification, not hosted Supabase/PostgREST acceptance.
        def reserve_once(statement):
            return subprocess.check_output(
                [*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
                env=ENV, input=statement, text=True,
            ).strip()

        for _approval_round in range(3):
            approval_request = str(uuid.uuid4())
            reserve_run = f"""
            begin;
            set local role service_role;
            insert into public.eyra_agent_runs(user_id,request_id,request_hash,input_preview)
            values ('00000000-0000-0000-0000-000000000001',
                    '{approval_request}',repeat('a',64),'Exact approved project fields')
            on conflict (user_id,request_id) do nothing returning id;
            do $eyra$ begin perform pg_sleep(0.2); end $eyra$;
            commit;
            """
            with ThreadPoolExecutor(max_workers=2) as pool:
                run_results = list(pool.map(reserve_once, [reserve_run, reserve_run]))
            winners = [result for result in run_results if result]
            if len(winners) != 1:
                raise AssertionError('Concurrent approval run reservation must have exactly one winner: ' + repr(run_results))
            reserved_run_id = winners[0]
            if str(uuid.UUID(reserved_run_id)) != reserved_run_id:
                raise AssertionError('Invalid reserved approval run identity')

            reserve_action = f"""
            begin;
            set local role service_role;
            insert into public.eyra_agent_actions(run_id,user_id,call_id,tool_name,arguments_hash)
            values ('{reserved_run_id}','00000000-0000-0000-0000-000000000001',
                    'exact_fields_approved','project.create',repeat('b',64))
            on conflict (run_id,call_id) do nothing returning id;
            do $eyra$ begin perform pg_sleep(0.2); end $eyra$;
            commit;
            """
            with ThreadPoolExecutor(max_workers=2) as pool:
                action_results = list(pool.map(reserve_once, [reserve_action, reserve_action]))
            if len([result for result in action_results if result]) != 1:
                raise AssertionError('Concurrent approval action reservation must have exactly one winner: ' + repr(action_results))
            sql(f"""
            do $eyra$ begin
                if (select count(*) from public.eyra_agent_runs
                    where user_id='00000000-0000-0000-0000-000000000001'
                      and request_id='{approval_request}') != 1 then
                    raise exception 'Duplicate durable approved run';
                end if;
                if (select count(*) from public.eyra_agent_actions
                    where run_id='{reserved_run_id}' and call_id='exact_fields_approved') != 1 then
                    raise exception 'Duplicate durable approved action';
                end if;
            end $eyra$;
            delete from public.eyra_agent_runs where id='{reserved_run_id}';
            """)
        print('PASS: independent PostgreSQL approval run/action reservations have exactly one winner and no duplicates in three overlapping rounds.', flush=True)
    def concurrent_timer_transition(_index):
        statement = """
        begin;
        set local role authenticated;
        set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
        select (public.transition_time_entry('70000000-0000-4000-8000-000000000002','pause',0)).timer_revision;
        select pg_sleep(0.2);
        commit;
        """
        return subprocess.run([*DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'], env=ENV, input=statement, text=True, capture_output=True)
    for _timer_race_round in range(3):
        sql("insert into public.time_entries(id,user_id,description,started_at) values ('70000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000001','Concurrent timer',now()-interval '1 hour');")
        with ThreadPoolExecutor(max_workers=2) as pool:
            timer_outcomes = list(pool.map(concurrent_timer_transition, [1, 2]))
        winners = [result for result in timer_outcomes if result.returncode == 0]
        stale = [result for result in timer_outcomes if result.returncode != 0 and '40001' in result.stderr]
        if len(winners) != 1 or len(stale) != 1:
            raise AssertionError('Expected one winning timer transition and one stale revision rejection: ' + repr([(r.returncode, r.stdout, r.stderr) for r in timer_outcomes]))
        sql("do $$ begin if not exists(select 1 from time_entries where id='70000000-0000-4000-8000-000000000002' and timer_revision=1 and jsonb_array_length(pause_intervals)=1) then raise exception 'Concurrent pause duplicated or lost history'; end if; end $$;")
        sql("delete from public.time_entries where id='70000000-0000-4000-8000-000000000002';")
    print('PASS: timer transitions serialize across independent PostgreSQL sessions; one stale request rejected with exactly one persisted pause (three rounds).', flush=True)
    # The readiness SQL is now executed on the REAL disposable PostgreSQL
    # schema, not just matched as source text. The synthetic migration registry
    # is local-test metadata only: it is NEVER copied or written remotely.
    if not bundle_replay:
        eyra_files = [
            '20261113090000_eyra_conversations.sql',
            '20261113114924_eyra_conversation_snapshots.sql',
            '20261113120556_eyra_snapshot_retry_identity.sql',
            '20261115233000_eyra_agent_runs.sql',
        ]
        if any(name not in MIGRATIONS for name in eyra_files):
            raise AssertionError('EYRA preflight fixture versions not in pinned local replay')
        registry_versions = ','.join("('" + file.split('_')[0] + "')" for file in eyra_files)
        sql("create schema supabase_migrations; "
            "create table supabase_migrations.schema_migrations(version text primary key); "
            "insert into supabase_migrations.schema_migrations(version) values " + registry_versions + ";")

        def inspect_eyra_catalog():
            output = subprocess.check_output([
                *DOCKER, 'exec', '-i', NAME, 'psql', '-U', 'postgres',
                '-qAt', '-v', 'ON_ERROR_STOP=1',
            ], env=ENV, input=(ROOT / 'scripts/eyra-schema-readiness.sql').read_text(), text=True)
            return json.loads(output.strip())

        def assert_eyra_preflight(expected, context):
            probe = inspect_eyra_catalog()
            evaluation = subprocess.check_output([
                'node', '--input-type=module', '-e',
                "import {evaluateEyraSchemaReadiness as check} from './src/lib/eyra-schema-readiness.mjs';"
                "let data=''; for await(const part of process.stdin) data+=part;"
                "process.stdout.write(JSON.stringify(check(JSON.parse(data))));",
            ], cwd=ROOT, input=json.dumps(probe), text=True)
            result = json.loads(evaluation)
            if result['schema_metadata_passed'] is not expected:
                raise AssertionError('EYRA readiness ' + context + ': ' + repr(result))
            if result['production_release_approved'] or result['remote_application_authorized']:
                raise AssertionError('EYRA catalog metadata must never authorize a remote release')
            return result

        def assert_backend_preflight(expected, context, mutation=None):
            statement = (ROOT / 'scripts/backend-contract-readiness.sql').read_text()
            if mutation:
                statement = 'BEGIN; ' + mutation + '; ' + statement + ' ROLLBACK;'
            try:
                output = subprocess.check_output([
                    *DOCKER, 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres',
                    '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
                ], env=ENV, input=statement, text=True)
            except subprocess.CalledProcessError:
                print('BACKEND_CONTRACT_FAILURE: ' + context, flush=True)
                raise
            evaluation = subprocess.check_output([
                'node', '--input-type=module', '-e',
                "import {evaluateBackendContract as check} from './scripts/check-backend-contract-readiness.mjs';"
                "let data=''; for await(const part of process.stdin) data+=part;"
                "process.stdout.write(JSON.stringify(check(JSON.parse(data))));",
            ], cwd=ROOT, input=output, text=True)
            result = json.loads(evaluation)
            if result['metadata_passed'] is not expected or result['production_authorized']:
                print('BACKEND_CONTRACT_FAILURE: ' + context, flush=True)
                raise AssertionError('Backend contract ' + context + ': ' + repr(result))
            return result

        # The broader hosted inventory must reject lookalike object kinds.
        # Run the actual read-only query on the disposable database only.
        hosted_contract_sql = (ROOT / 'scripts/hosted-schema-contract-preflight.sql').read_text()

        def inspect_hosted_contract(mutation=None):
            statement = hosted_contract_sql
            if mutation:
                statement = 'BEGIN; ' + mutation + '; ' + statement + ' ROLLBACK;'
            return json.loads(sql_database('postgres', statement))

        def hosted_object_present(report, kind, schema, name):
            matches = [row for row in report['objects']
                       if (row['kind'], row['schema_name'], row['object_name']) == (kind, schema, name)]
            if len(matches) != 1:
                raise AssertionError('Ambiguous hosted catalog object: ' + name)
            return matches[0]['present']

        def hosted_rpc_present(report, name):
            matches = [row for row in report['rpcs'] if row['name'] == name]
            if len(matches) != 1:
                raise AssertionError('Ambiguous hosted catalog RPC: ' + name)
            return matches[0]['present']

        hosted_baseline = inspect_hosted_contract()
        if not (hosted_rpc_present(hosted_baseline, 'accept_eylo_team_invite')
                and hosted_object_present(hosted_baseline, 'function', 'public', 'search_eyra_memory')
                and hosted_object_present(hosted_baseline, 'column', 'public', 'eylo_peer_submissions.request_id')):
            raise AssertionError('Missing canonical hosted inventory control objects')
        wrong_exact = inspect_hosted_contract(
            'alter function public.accept_eylo_team_invite(uuid) rename to accept_eylo_team_invite_hosted_fixture; '
            "create procedure public.accept_eylo_team_invite(uuid) language plpgsql as 'BEGIN NULL; END;'")
        if hosted_rpc_present(wrong_exact, 'accept_eylo_team_invite'):
            raise AssertionError('Hosted exact RPC accepted a procedure')
        wrong_named = inspect_hosted_contract(
            'alter function public.search_eyra_memory(text,integer) rename to search_eyra_memory_hosted_fixture; '
            "create procedure public.search_eyra_memory(text,integer) language plpgsql as 'BEGIN NULL; END;'")
        if hosted_object_present(wrong_named, 'function', 'public', 'search_eyra_memory'):
            raise AssertionError('Hosted named function accepted a procedure')
        wrong_column = inspect_hosted_contract(
            'alter table public.eylo_peer_submissions rename to eylo_peer_submissions_hosted_fixture; '
            'create view public.eylo_peer_submissions as select request_id, authorization_connection_id '
            'from public.eylo_peer_submissions_hosted_fixture')
        if any(hosted_object_present(wrong_column, 'column', 'public', 'eylo_peer_submissions.' + name)
               for name in ('request_id', 'authorization_connection_id')):
            raise AssertionError('Hosted table column accepted a view')
        if inspect_hosted_contract() != hosted_baseline:
            raise AssertionError('Hosted catalog object-kind rollback failed')
        print('PASS: broader hosted catalog rejects procedures and view columns in disposable PostgreSQL.', flush=True)

        # Execute the canonical full-platform grant query against the real
        # disposable database, not just synthetic JavaScript catalog receipts.
        # Each deliberately unsafe change is transaction-local and rolled back.
        platform_query = subprocess.check_output([
            'node', 'scripts/check-platform-privileges.mjs', '--sql',
        ], cwd=ROOT, text=True).strip().rstrip(';')
        platform_json_query = (
            'WITH audit AS (' + platform_query + ') '
            'SELECT jsonb_agg(to_jsonb(audit) ORDER BY name) FROM audit;'
        )

        def inspect_platform_privileges(mutation=None):
            statement = platform_json_query
            if mutation:
                statement = 'BEGIN; ' + mutation + '; ' + statement + ' ROLLBACK;'
            observed = sql_database('postgres', statement)
            evaluation = subprocess.check_output([
                'node', '--input-type=module', '-e',
                "import {readFileSync} from 'node:fs';"
                "import {evaluatePlatformPrivilegeAudit as check} from './scripts/platform-schema-audit.mjs';"
                "const inventory=JSON.parse(readFileSync('docs/integration/product-matrix.json','utf8'));"
                "let data='';for await(const part of process.stdin)data+=part;"
                "process.stdout.write(JSON.stringify(check(inventory,JSON.parse(data))));",
            ], cwd=ROOT, input=observed, text=True)
            result = json.loads(evaluation)
            if result['production_authorized'] or result['hosted_acceptance_proven'] or result['target_identity_verified']:
                raise AssertionError('Local metadata must not authorize hosted release')
            return result

        platform_baseline = inspect_platform_privileges()
        if not platform_baseline['metadata_check_passed']:
            raise AssertionError('Canonical platform catalog incomplete: ' + repr(platform_baseline))
        for mutation, field, table in [
            ('grant select on public.billing_entitlements to anon', 'server_only_exposed', 'billing_entitlements'),
            ('grant select(user_id) on public.billing_entitlements to authenticated', 'server_only_exposed', 'billing_entitlements'),
            ('alter table public.eyra_memories disable row level security', 'rlsDisabled', 'eyra_memories'),
            ('alter table public.eyra_memory_preferences rename to eyra_memory_preferences_audit_fixture', 'missing', 'eyra_memory_preferences'),
        ]:
            result = inspect_platform_privileges(mutation)
            if result['metadata_check_passed'] or result[field] != [table]:
                raise AssertionError('Full platform catalog negative control failed: ' + repr(result))
        if inspect_platform_privileges() != platform_baseline:
            raise AssertionError('Disposable privilege audit rollback did not restore baseline')
        print('PASS: full-platform catalog privilege audit, table and column grant negative controls, missing table and RLS negative controls, rollback verified.', flush=True)

        # Read-only memory recovery preflight: verify present, partial,
        # missing-dependency and absent states on the disposable schema.
        memory_preflight_sql = (ROOT / 'supabase/recovery/eyra_explicit_memory_preflight.sql').read_text()

        def inspect_memory_recovery(mutation=None):
            statement = memory_preflight_sql
            if mutation:
                statement = 'BEGIN; ' + mutation + '; ' + statement + ' ROLLBACK;'
            result = json.loads(sql_database('postgres', statement))
            if any(result[key] is not False for key in (
                'migration_history_verified', 'hosted_acceptance_proven',
                'production_application_authorized',
            )):
                raise AssertionError('Presence check must not authorize recovery or release')
            return result

        memory_baseline = inspect_memory_recovery()
        if (memory_baseline['dependencies_present'], memory_baseline['candidate_objects_present'],
                memory_baseline['decision']) != (6, 6, 'PRESENT_REQUIRES_CONTRACT_VERIFICATION'):
            raise AssertionError('Unexpected canonical memory schema: ' + repr(memory_baseline))
        for mutation, expected in [
            ('alter table public.eyra_memory_preferences rename to eyra_memory_preferences_preflight_fixture',
             (6, 5, 'BLOCKED_PARTIAL_SCHEMA')),
            ('alter function public.set_updated_date() rename to set_updated_date_preflight_fixture',
             (5, 6, 'BLOCKED_MISSING_DEPENDENCY')),
            ('alter table public.eyra_memories rename to eyra_memories_preflight_fixture; '
             'alter table public.eyra_memory_preferences rename to eyra_memory_preferences_preflight_fixture; '
             'alter function public.set_eyra_memory_consent(boolean) rename to set_eyra_memory_consent_preflight_fixture; '
             'alter function public.search_eyra_memory(text,integer) rename to search_eyra_memory_preflight_fixture; '
             'alter function private.require_eyra_memory_consent() rename to require_eyra_memory_consent_preflight_fixture; '
             'alter function private.verify_eyra_memory_account_deletion() rename to verify_eyra_memory_account_deletion_preflight_fixture',
             (6, 0, 'ABSENT_REQUIRES_STAGING_REVIEW')),
        ]:
            observed = inspect_memory_recovery(mutation)
            if (observed['dependencies_present'], observed['candidate_objects_present'], observed['decision']) != expected:
                raise AssertionError('Memory recovery preflight did not distinguish schema state: ' + repr(observed))
        if inspect_memory_recovery() != memory_baseline:
            raise AssertionError('Memory recovery preflight rollback failed to restore baseline')
        print('PASS: memory recovery metadata states and transaction-local rollback; no hosted authorization.', flush=True)

        assert_backend_preflight(True, 'canonical local schema')
        # Negative controls are confined to the disposable container.
        sql('grant execute on function public.search_eyra_memory(text,integer) to anon;')
        assert_backend_preflight(False, 'anonymous memory search grant')
        sql('revoke execute on function public.search_eyra_memory(text,integer) from anon;')
        sql('alter table public.eyra_memories disable row level security;')
        assert_backend_preflight(False, 'disabled memory RLS')
        sql('alter table public.eyra_memories enable row level security;')
        assert_backend_preflight(True, 'restored local schema')
        # Names alone are insufficient: a SQL procedure cannot replace a
        # PostgREST function, and a view cannot replace a supervision table.
        wrong_rpc = assert_backend_preflight(False, 'procedure impersonating RPC',
            'alter function public.search_eyra_memory(text,integer) rename to search_eyra_memory_contract_fixture; '
            "create procedure public.search_eyra_memory(text,integer) language plpgsql as 'BEGIN NULL; END;'; "
            'revoke execute on procedure public.search_eyra_memory(text,integer) from public, anon; '
            'grant execute on procedure public.search_eyra_memory(text,integer) to authenticated')
        if wrong_rpc['failures'] != ['public.search_eyra_memory(text,integer)']:
            raise AssertionError('Procedure negative control failed: ' + repr(wrong_rpc))
        wrong_table = assert_backend_preflight(False, 'view impersonating supervision table',
            'alter table public.eylo_peer_submissions rename to eylo_peer_submissions_contract_fixture; '
            'create view public.eylo_peer_submissions as select authorization_connection_id, request_id '
            'from public.eylo_peer_submissions_contract_fixture')
        if wrong_table['failures'] != ['eylo_peer_submissions.authorization_connection_id', 'eylo_peer_submissions.request_id']:
            raise AssertionError('View negative control failed: ' + repr(wrong_table))
        wrong_memory = assert_backend_preflight(False, 'view impersonating memory table',
            'alter table public.eyra_memory_preferences rename to eyra_memory_preferences_contract_fixture; '
            'create view public.eyra_memory_preferences as select * from public.eyra_memory_preferences_contract_fixture')
        if wrong_memory['failures'] != ['public.eyra_memory_preferences']:
            raise AssertionError('Memory view negative control failed: ' + repr(wrong_memory))
        assert_backend_preflight(True, 'object-kind controls rolled back')
        # Verify exact failure attribution for isolated contract drift. These
        # mutations run inside BEGIN/ROLLBACK in the disposable database only.
        backend_baseline = assert_backend_preflight(True, 'before individual contract controls')
        for mutation, expected_failure in [
            ('revoke execute on function public.search_eyra_memory(text,integer) from authenticated',
             'public.search_eyra_memory(text,integer)'),
            ('grant execute on function public.search_eyra_memory(text,integer) to public',
             'public.search_eyra_memory(text,integer)'),
            ('alter function public.complete_recurring_life_task(uuid,timestamptz) rename to complete_recurring_life_task_contract_fixture',
             'public.complete_recurring_life_task(uuid,timestamptz)'),
            ('alter table public.eylo_peer_submissions rename column authorization_connection_id to authorization_connection_id_contract_fixture',
             'eylo_peer_submissions.authorization_connection_id'),
            ('alter table public.eylo_peer_submissions rename column request_id to request_id_contract_fixture',
             'eylo_peer_submissions.request_id'),
        ]:
            result = assert_backend_preflight(False, expected_failure, mutation)
            if result['failures'] != [expected_failure]:
                raise AssertionError('Individual backend contract negative control failed: ' + repr(result))
            if assert_backend_preflight(True, 'rollback of ' + expected_failure) != backend_baseline:
                raise AssertionError('Individual backend contract rollback failed: ' + expected_failure)
        print('PASS: backend contract exact failure attribution for grants, RPC and supervision columns; each rollback restored baseline.', flush=True)

        print('PASS: backend contract catalog checks and negative controls in disposable PostgreSQL.', flush=True)

        good_catalog = assert_eyra_preflight(True, 'canonical local schema')
        if good_catalog['decision'] != 'HOSTED_TWO_ACCOUNT_ACCEPTANCE_REQUIRED':
            raise AssertionError('Staging two-user acceptance must remain mandatory')
        print('PASS: real disposable PostgreSQL EYRA metadata preflight verifies schema, grants and invoker RPC without authorizing release.', flush=True)

        # Negative controls mutate ONLY this temporary database AFTER existing
        # functional SQL tests, to verify SQL + evaluator really detect drift.
        sql('revoke select on public.eyra_agent_runs from authenticated;')
        assert_eyra_preflight(False, 'revoked authenticated run-ledger read')
        sql('grant select on public.eyra_agent_runs to authenticated;')
        sql('alter table public.eyra_messages disable row level security;')
        assert_eyra_preflight(False, 'disabled message RLS')
        print('PASS: local EYRA preflight fails closed for revoked SELECT and disabled RLS.', flush=True)
    else:
        print('SKIP: EYRA ledger metadata preflight requires the full canonical local migration replay.', flush=True)
    print('PASS: PostgreSQL migration execution, two-role workspace isolation, version history, search, project links and Storage metadata policies.', flush=True)
    print('NOT VERIFIED: hosted Supabase Auth, PostgREST, Storage bytes, deployed schema, or hosted service-role operations.', flush=True)
finally:
    subprocess.run([*DOCKER, 'rm', '-f', NAME], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
