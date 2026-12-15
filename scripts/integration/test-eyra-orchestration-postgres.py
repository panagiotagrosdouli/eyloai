"""Exercise the proposed EYRA orchestration schema on a disposable Docker database only.

No remote database URL, migration history or production credentials are used.
This is a preflight for the proposal, not authorization to apply it.
"""
import os
from pathlib import Path
import shutil
import subprocess
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
IMAGE = 'postgres:17.6-bookworm'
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

def main():
    if not shutil.which('docker'):
        raise SystemExit('Docker is required; no database was started.')
    schema = (ROOT / 'docs/eyra-orchestration-schema-proposal.sql').read_text()
    table = 'public.eyra_orchestration_plans'
    fingerprint = 'a' * 64
    try:
        docker('run', '-d', '--name', NAME, '--network', 'none', '--tmpfs',
               '/var/lib/postgresql/data', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
               IMAGE, check=True, stdout=subprocess.DEVNULL)
        for _ in range(100):
            ready = docker('exec', NAME, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres',
                           capture_output=True)
            if ready.returncode == 0:
                break
            time.sleep(0.25)
        else:
            raise RuntimeError('Disposable PostgreSQL did not become ready.')
        ledger = (ROOT / 'supabase/migrations/20261115233000_eyra_agent_runs.sql').read_text()
        sql(BOOTSTRAP + ledger + schema)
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
        service(f"""insert into public.eyra_agent_actions
            (run_id,user_id,call_id,tool_name,arguments_hash)
            select '{run_id}','{OWNER}','extra-'||n,'library.list_papers','{fingerprint}' from generate_series(1,10) n;""")
        require(service(f"select jsonb_array_length({rpc}->'actions');"),'9','overflow sentinel is not silently accepted as a valid eight-step batch')
        sql(f"delete from auth.users where id='{OWNER}';")
        require(sql(f"select count(*) from {table} where user_id='{OWNER}';"),
                '0', 'account deletion cascades owner plans')
        require(sql(f"select count(*) from {table} where user_id='{OTHER}';"),
                '1', 'other owner survives cascade')
        print('PASS: disposable orchestration proposal preflight complete.', flush=True)
    finally:
        docker('rm', '-f', NAME, capture_output=True)


if __name__ == '__main__':
    main()
