"""Exercise the proposed EYRA orchestration schema on a disposable Docker database only.

No remote database URL, migration history or production credentials are used.
This is a preflight for the proposal, not authorization to apply it.
"""
import os
import re
from pathlib import Path
import shutil
import subprocess
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
# Docker Official Images postgres:17.6-bookworm multi-platform index digest.
IMAGE_DIGEST = 'sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3'
IMAGE = 'docker.io/library/postgres@' + IMAGE_DIGEST
MIRROR_IMAGE = 'public.ecr.aws/docker/library/postgres@' + IMAGE_DIGEST
NAME = 'eyra-plan-test-' + uuid.uuid4().hex[:12]
ENV = {key: value for key, value in os.environ.items()
       if key not in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH')}
OWNER = '00000000-0000-4000-8000-000000000001'
OTHER = '00000000-0000-4000-8000-000000000002'
REQUEST = '10000000-0000-4000-8000-000000000001'
BOOTSTRAP = """
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $auth_uid$ select null::uuid $auth_uid$;
"""

def docker(*args, **kwargs):
    return subprocess.run([*DOCKER, *args], env=ENV, timeout=120, **kwargs)

def select_postgres_image():
    """Use only the reviewed image digest; alternate registry only on throttling."""
    for image in (IMAGE, MIRROR_IMAGE):
        cached = docker('image', 'inspect', image,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if cached.returncode == 0:
            return image
        pull = docker('pull', image,
                              stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        if pull.returncode == 0:
            return image
        throttled = re.search(r'^\s*(?:docker:\s*)?Error response from daemon:.*(?:toomanyrequests|too many requests)',
                              pull.stderr, flags=re.IGNORECASE | re.MULTILINE)
        if throttled:
            print('Error response from daemon: too many requests', flush=True)
        if not throttled or image == MIRROR_IMAGE:
            raise subprocess.CalledProcessError(pull.returncode, pull.args)
    raise RuntimeError('No verified disposable PostgreSQL image available')


def sql(statement, expected_error=None):
    result = docker('exec', '-i', NAME, 'psql', '-X', '-U', 'postgres',
                    '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
                    '-qAt', input=statement, text=True, capture_output=True)
    if expected_error is not None:
        if result.returncode == 0 or expected_error not in result.stderr:
            raise AssertionError('Expected SQLSTATE ' + expected_error + ': ' + result.stderr)
        return ''
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()

def require(actual, expected, label):
    if actual != expected:
        raise AssertionError(f'{label}: expected {expected!r}, received {actual!r}')
    print('PASS:', label, flush=True)

def service(statement):
    return sql('set role service_role;\n' + statement)


def verify_ledger_hardening():
    # Run after the original advisory snapshot tests, in the same disposable
    # container only. The previous fixture leaves OTHER and a completed run.
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    registry = 'public.eyra_run_request_reservations'
    # The restricted Auth connection and canonical grant passes were created
    # before the orchestration proposal in main(), as in a forward migration.
    require(sql("select has_column_privilege('supabase_auth_admin','storage.objects','owner_id','SELECT');"),
            't', 'canonical cascade grants recognize disposable Storage owner key')
    require(sql("select has_table_privilege('supabase_auth_admin','storage.objects','SELECT');"),
            'f', 'canonical cascade grants do not permit table-wide Storage reads')
    require(sql("select has_column_privilege('supabase_auth_admin','storage.objects','id','SELECT');"),
            'f', 'canonical cascade grants do not permit unrelated Storage column reads')
    sql((ROOT / 'docs/eyra-ledger-hardening-proposal.sql').read_text())
    auth_role = 'supabase_auth_admin'
    for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'):
        require(sql(f"select has_table_privilege('{auth_role}','{registry}','{verb}');"),
                't' if verb == 'DELETE' else 'f', f'Auth role {verb} table grant')
    require(sql(f"select has_column_privilege('{auth_role}','{registry}','user_id','SELECT');"),
            't', 'Auth role may read only the cascade key')
    require(sql(f"select has_column_privilege('{auth_role}','{registry}','request_id','SELECT');"),
            'f', 'Auth role may not read request IDs')
    sql(f'set role {auth_role}; select request_id from {registry};', '42501')
    sql(f'set role {auth_role}; select * from {registry};', '42501')
    sql(f'set role {auth_role}; update {registry} set request_id=gen_random_uuid();', '42501')
    sql(f"set role {auth_role}; insert into {registry}(user_id,request_id) values ('{OTHER}',gen_random_uuid());", '42501')
    require(sql(f'set role {auth_role}; select count(user_id) from {registry};'),
            '0', 'Auth role has no direct RLS read policy')
    require(sql(f'set role {auth_role}; delete from {registry} returning user_id;'),
            '', 'Auth role cannot directly delete reservation rows')
    require(sql(f"select count(*) from {registry} where user_id='{OTHER}';"),
            '1', 'existing run identities backfilled')
    sql(f"insert into auth.users values ('{OWNER}');")
    require(sql(f"select relrowsecurity from pg_class where oid='{registry}'::regclass;"),
            't', 'reservation registry has RLS')
    for role in ('anon', 'authenticated', 'service_role'):
        for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'):
            allowed = role == 'service_role' and verb in ('SELECT', 'INSERT')
            require(sql(f"select has_table_privilege('{role}','{registry}','{verb}');"),
                    't' if allowed else 'f', f'{role} {verb} reservation grant')
    for role in ('anon', 'authenticated'):
        sql(f'set role {role}; select * from {registry};', '42501')
    sql(f'set role service_role; delete from {registry};', '42501')
    sql(f"set role service_role; update {registry} set request_id=gen_random_uuid();", '42501')

    request = '50000000-0000-4000-8000-000000000001'
    rollback_request = '50000000-0000-4000-8000-000000000002'
    def insert_run(user, req=request):
        return f"""insert into public.eyra_agent_runs(user_id,request_id,request_hash,input_preview)
          values ('{user}','{req}',repeat('a',64),'synthetic')
          on conflict(user_id,request_id) do nothing returning id;"""
    barrier = Barrier(2, timeout=15)
    def claim(_):
        barrier.wait()
        return service(insert_run(OWNER))
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(claim, range(2)))
    winners = [value for value in results if value]
    require(str(len(winners)), '1', 'concurrent run claim has one winner')
    run = winners[0]
    other_run = service(insert_run(OTHER))
    if not other_run or other_run == run:
        raise AssertionError('Cross-owner request independence failed')
    require(service(insert_run(OWNER)), '', 'duplicate run returns no reservation')
    require(service(insert_run(OWNER).replace("repeat('a',64)", "repeat('b',64)")),
            '', 'conflicting fingerprint cannot reserve same identity')
    sql('set role service_role; begin; ' + insert_run(OWNER, rollback_request) + 'rollback;')
    if not service(insert_run(OWNER, rollback_request)):
        raise AssertionError('Rolled-back reservation stranded request')
    sql(f"set role service_role; update public.eyra_agent_runs set request_hash=repeat('b',64) where id='{run}';", '23514')
    sql(f"set role service_role; update public.eyra_agent_runs set request_id=gen_random_uuid() where id='{run}';", '23514')
    def reserve(call, parent=run, owner=OWNER):
        return f"""insert into public.eyra_agent_actions(run_id,user_id,call_id,tool_name,arguments_hash)
          values ('{parent}','{owner}','{call}','tasks.list',repeat('c',64))
          on conflict(run_id,call_id) do nothing returning id;"""
    sql('set role service_role; ' + reserve('foreign', owner=OTHER), '23503')
    sql('set role service_role; ' + reserve('missing', parent=request), '23503')
    action = service(reserve('first'))
    if not action:
        raise AssertionError('Running owner could not reserve')
    require(service(reserve('first')), '', 'duplicate action not dispatched')
    sql(f"set role service_role; update public.eyra_agent_actions set arguments_hash=repeat('d',64) where id='{action}';", '23514')
    sql(f"set role service_role; update public.eyra_agent_actions set tool_name='project.create' where id='{action}';", '23514')
    service(f"update public.eyra_agent_actions set status='succeeded',finished_at=now() where id='{action}';")

    # Force cancellation to hold the parent lock first. Poll an observable PG
    # wait state, not a guessed scheduling delay. Contending reservation must
    # wait on that lock; after commit it must return no identity.
    cancel = f"update public.eyra_agent_runs set status='cancelled',finished_at=now() where id='{run}' and status='running';"
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(service, "set application_name='eyra-cancel-lock'; begin; " + cancel + " select pg_sleep(5); commit;")
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if sql("select count(*) from pg_stat_activity where application_name='eyra-cancel-lock' and wait_event='PgSleep';") == '1':
                break
            if future.done():
                raise AssertionError('Cancellation did not hold observable lock')
            time.sleep(0.05)
        else:
            raise AssertionError('Cancellation lock observation timed out')
        sql("set role service_role; set lock_timeout='300ms'; " + reserve('contending'), '55P03')
        future.result(timeout=15)
    require(service(reserve('after-cancel')), '', 'committed cancellation blocks new reservation')
    # Reverse lock order: action INSERT holds the parent lock until commit.
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(service, "set application_name='eyra-action-lock'; begin; " + reserve('before-cancel', other_run, OTHER) + " select pg_sleep(5); commit;")
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if sql("select count(*) from pg_stat_activity where application_name='eyra-action-lock' and wait_event='PgSleep';") == '1':
                break
            if future.done():
                raise AssertionError('Reservation did not hold observable lock')
            time.sleep(0.05)
        else:
            raise AssertionError('Reservation lock observation timed out')
        other_cancel = f"update public.eyra_agent_runs set status='cancelled',finished_at=now() where id='{other_run}' and status='running';"
        sql("set role service_role; set lock_timeout='300ms'; " + other_cancel, '55P03')
        if not future.result(timeout=15).strip():
            raise AssertionError('First reservation did not commit')
    service(other_cancel)
    require(service(reserve('after-cancel', other_run, OTHER)), '', 'reverse lock order also blocks subsequent reservation')
    require(service(f"select count(*) from public.eyra_agent_actions where run_id='{other_run}' and call_id='before-cancel';"), '1', 'in-flight reservation remains visible for reconciliation')

    service(f"delete from public.eyra_agent_runs where id='{run}' and status='cancelled';")
    require(service(insert_run(OWNER)), '', 'history deletion does not reopen replay identity')
    require(service(f"select count(*) from public.eyra_agent_runs where id='{run}';"), '0', 'deleted run content absent')
    require(service(f"select count(*) from {registry} where user_id='{OWNER}' and request_id='{request}';"), '1', 'minimal reservation survives history deletion')
    # Explicit account erasure is distinct from ordinary history deletion.
    # Run the parent DELETE as the restricted Auth role, not the database owner.
    before_other = service(f"select request_id from {registry} where user_id='{OTHER}' order by request_id;")
    require(sql(f"set role {auth_role}; delete from auth.users where id='{OWNER}' returning id;"),
            OWNER, 'restricted Auth role deletes the requested owner')
    require(sql(f"select count(*) from auth.users where id='{OWNER}';"), '0', 'owner Auth row erased')
    require(sql(f"select count(*) from {registry} where user_id='{OWNER}';"), '0', 'account erasure removes owner reservations')
    require(sql(f"select count(*) from public.eyra_agent_runs where user_id='{OWNER}';"), '0', 'account erasure removes owner runs')
    require(sql(f"select count(*) from public.eyra_agent_actions where user_id='{OWNER}';"), '0', 'account erasure removes owner actions')
    require(service(f"select request_id from {registry} where user_id='{OTHER}' order by request_id;"),
            before_other, 'other owner reservation identities unchanged')
    require(sql(f"select count(*) from {registry} where user_id='{OTHER}';"), '2', 'other owner reservations preserved')
    require(service(f"select count(*) from public.eyra_agent_actions where run_id='{other_run}' and call_id='before-cancel' and status='started';"),
            '1', 'other owner unresolved action preserved')
    print('PASS: disposable ledger hardening proposal preflight complete.', flush=True)


def main():
    if not shutil.which('docker'):
        raise SystemExit('Docker is required; no database was started.')
    schema = (ROOT / 'docs/eyra-orchestration-schema-proposal.sql').read_text()
    table = 'public.eyra_orchestration_plans'
    fingerprint = 'a' * 64
    try:
        try:
            image = select_postgres_image()
            docker('run', '--pull=never', '-d', '--name', NAME, '--network', 'none', '--tmpfs',
                   '/var/lib/postgresql/data', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
                   image, check=True, stdout=subprocess.DEVNULL)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            print('LOCAL_POSTGRES_STARTUP_FAILURE: docker-start', flush=True)
            raise
        for _ in range(100):
            ready = docker('exec', NAME, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres',
                           capture_output=True)
            if ready.returncode == 0:
                break
            time.sleep(0.25)
        else:
            print('LOCAL_POSTGRES_STARTUP_FAILURE: postgres-readiness', flush=True)
            raise RuntimeError('Disposable PostgreSQL did not become ready.')
        ledger = (ROOT / 'supabase/migrations/20261115233000_eyra_agent_runs.sql').read_text()
        sql(BOOTSTRAP + ledger)
        # Reproduce the forward-only grant ordering: old tables exist when
        # canonical cascade grants run; the new plan table does not yet exist.
        sql("""create role supabase_auth_admin nologin;
          create schema storage;
          create table storage.objects (id uuid primary key default gen_random_uuid(), owner_id uuid);
          alter table storage.objects enable row level security;
          grant usage on schema auth to supabase_auth_admin;
          grant select (id), delete on auth.users to supabase_auth_admin;""")
        for migration in ('20261128152000_auth_account_cascade_privileges.sql',
                          '20261128170000_auth_account_cascade_key_reads.sql'):
            sql((ROOT / 'supabase/migrations' / migration).read_text())
        sql((ROOT / 'docs/eyra-queue-schema-proposal.sql').read_text())
        sql(schema)
        sql(f"insert into auth.users values ('{OWNER}'), ('{OTHER}');")
        require(sql(f"select relrowsecurity from pg_class where oid='{table}'::regclass;"),
                't', 'RLS enabled on proposed table')
        for role in ('anon', 'authenticated'):
            for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'):
                require(sql(f"select has_table_privilege('{role}','{table}','{verb}');"),
                        'f', f'{role} has no {verb} grant')
            sql(f'set role {role}; select * from {table};', '42501')
        for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'):
            expected = 't' if verb in ('SELECT', 'INSERT') else 'f'
            require(sql(f"select has_table_privilege('service_role','{table}','{verb}');"),
                    expected, f'service role {verb} grant')
        def insert(user, plan=REQUEST, digest=fingerprint, payload="'{}'::jsonb"):
            return f"""insert into {table} (user_id,plan_id,plan_hash,plan_input)
                values ('{user}','{plan}','{digest}',{payload});"""
        service(insert(OWNER))
        service(insert(OTHER))
        sql('set role service_role; ' + insert(OWNER), '23505')
        print('PASS: duplicate owner/plan rejected; same plan across owners allowed', flush=True)
        other_plan = '20000000-0000-4000-8000-000000000001'
        for digest in ('a' * 63, 'A' * 64, 'g' * 64):
            sql('set role service_role; ' + insert(OWNER, other_plan, digest), '23514')
        for payload in ("'[]'::jsonb", "'null'::jsonb", "jsonb_build_object('large',repeat('x',8193))"):
            sql('set role service_role; ' + insert(OWNER, other_plan, payload=payload), '23514')
        sql('set role service_role; ' + insert(other_plan), '23503')
        print('PASS: malformed digest, nonobject/oversized JSON and unknown owner rejected', flush=True)
        sql(f"set role service_role; update {table} set plan_hash=repeat('b',64);", '42501')
        sql(f"set role service_role; delete from {table};", '42501')
        require(service(f"select count(*) from {table} where user_id='{OWNER}' and plan_id='{REQUEST}';"),
                '1', 'exact owner and plan lookup')
        require(service(f"select plan_hash from {table} where user_id='{OTHER}' and plan_id='{REQUEST}';"),
                fingerprint, 'other owner record preserved')
        # An independently prepared saved plan and exact run/action identities.
        step_request = '30000000-0000-4000-8000-000000000001'
        run_id = '40000000-0000-4000-8000-000000000001'
        other_run = '40000000-0000-4000-8000-000000000002'
        payload = f"jsonb_build_object('planId','{other_plan}','steps',jsonb_build_array(jsonb_build_object('requestId','{step_request}')))"
        service(insert(OWNER, other_plan, payload=payload))
        service(f"""insert into public.eyra_agent_runs
            (id,user_id,request_id,request_hash,input_preview,status,finished_at,response_text)
            values ('{run_id}','{OWNER}','{step_request}','{fingerprint}','fixture','completed',now(),'private response'),
            ('{other_run}','{OTHER}','{step_request}','{fingerprint}','fixture','completed',now(),'other response');""")
        service(f"""insert into public.eyra_agent_actions
            (run_id,user_id,call_id,tool_name,arguments_hash,status,finished_at,outcome)
            values ('{run_id}','{OWNER}','orchestration_read_v1','library.list_papers','{fingerprint}','succeeded',now(),'{{"private":"outcome"}}'),
            ('{other_run}','{OTHER}','orchestration_read_v1','library.list_papers','{fingerprint}','succeeded',now(),'{{"private":"other"}}');""")
        rpc = f"public.eyra_orchestration_snapshot('{OWNER}','{other_plan}','{fingerprint}')"
        for role in ('anon','authenticated'):
            sql(f"set role {role}; select {rpc};", '42501')
        require(service(f"select jsonb_array_length({rpc}->'runs') || ':' || jsonb_array_length({rpc}->'actions');"),
                '1:1','snapshot contains only owner plan receipts')
        require(service(f"select {rpc}->'runs'->0->>'id';"),run_id,'exact run identity')
        require(service(f"select ({rpc}::text like '%private response%' or {rpc}::text like '%outcome%')::text;"),
                'false','snapshot excludes private content')
        require(service(f"select (public.eyra_orchestration_snapshot('{OWNER}','{other_plan}',repeat('b',64)) is null)::text;"),
                'true','wrong plan hash yields no snapshot')
        joint = f"public.eyra_orchestration_queue_snapshot('{OWNER}','{other_plan}','{fingerprint}')"
        for role in ('anon','authenticated','supabase_auth_admin'):
            sql(f"set role {role}; select {joint};", '42501')
        require(service(f"select jsonb_array_length({joint}->'queue');"), '0', 'missing queue remains unobserved')
        for user, tool in ((OWNER,'library.list_papers'),(OTHER,'tasks.list')):
            service(f"""insert into public.eyra_queue_jobs(user_id,request_id,tool,not_before_ms,status,version)
                values ('{user}','{step_request}','{tool}',1000,'awaiting_approval',0);""")
        service(f"""insert into public.eyra_queue_jobs(user_id,request_id,tool,not_before_ms,status,version)
            values ('{OWNER}','{other_plan}','tasks.list',1000,'awaiting_approval',0);""")
        require(service(f"select jsonb_array_length({joint}->'runs') || ':' || jsonb_array_length({joint}->'actions') || ':' || jsonb_array_length({joint}->'queue');"),
                '1:1:1','joint snapshot excludes other owner and unrelated request')
        require(service(f"select {joint}->'queue'->0->>'ownerId';"), OWNER,'joint queue owner')
        require(service(f"select {joint}->'queue'->0->>'requestId';"), step_request,'joint queue request')
        require(service(f"select {joint}->'queue'->0->>'tool';"), 'library.list_papers','joint queue tool')
        require(service(f"select ({joint}::text like '%private response%' or {joint}::text like '%outcome%')::text;"),
                'false','joint snapshot excludes private result content')
        require(service(f"select (public.eyra_orchestration_queue_snapshot('{OWNER}','{other_plan}',repeat('b',64)) is null)::text;"),
                'true','joint wrong hash returns no snapshot')
        service(f"""insert into public.eyra_agent_actions
            (run_id,user_id,call_id,tool_name,arguments_hash)
            select '{run_id}','{OWNER}','extra-'||n,'library.list_papers','{fingerprint}' from generate_series(1,10) n;""")
        require(service(f"select jsonb_array_length({rpc}->'actions');"),'9','overflow sentinel is not silently accepted as a valid eight-step batch')
        for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'):
            require(sql(f"select has_table_privilege('supabase_auth_admin','{table}','{verb}');"),
                    't' if verb == 'DELETE' else 'f', f'Auth role {verb} plan table grant')
        require(sql(f"select has_column_privilege('supabase_auth_admin','{table}','user_id','SELECT');"),
                't', 'Auth role may read plan cascade key')
        for field in ('plan_id', 'plan_hash', 'plan_input', 'created_at'):
            require(sql(f"select has_column_privilege('supabase_auth_admin','{table}','{field}','SELECT');"),
                    'f', f'Auth role cannot read {field}')
        sql(f'set role supabase_auth_admin; select plan_input from {table};', '42501')
        require(sql(f'set role supabase_auth_admin; select count(user_id) from {table};'),
                '0', 'Auth role has no direct plan RLS read policy')
        require(sql(f'set role supabase_auth_admin; delete from {table} returning user_id;'),
                '', 'Auth role cannot directly erase plan rows')
        require(sql(f"select count(*) from {table} where user_id='{OWNER}';"),
                '2', 'direct delete did not erase owner plans')
        require(sql(f"set role supabase_auth_admin; delete from auth.users where id='{OWNER}' returning id;"),
                OWNER, 'restricted Auth role erases requested account')
        require(sql(f"select count(*) from {table} where user_id='{OWNER}';"),
                '0', 'account deletion cascades owner plans')
        require(sql(f"select count(*) from {table} where user_id='{OTHER}';"),
                '1', 'other owner survives cascade')
        require(sql(f"select count(*) from public.eyra_queue_jobs where user_id='{OWNER}';"), '0', 'owner queue cascades')
        require(sql(f"select count(*) from public.eyra_queue_jobs where user_id='{OTHER}';"), '1', 'other owner queue preserved')
        print('PASS: disposable orchestration proposal preflight complete.', flush=True)
        verify_ledger_hardening()
    finally:
        docker('rm', '-f', NAME, capture_output=True)


if __name__ == '__main__':
    main()
