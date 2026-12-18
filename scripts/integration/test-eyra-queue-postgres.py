"""Exercise the proposed EYRA queue schema on a disposable Docker database only.

No remote database URL, migration history or production credentials are used.
This is a preflight for the proposal, not authorization to apply it.
"""
import os
from pathlib import Path
import shutil
import subprocess
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']
IMAGE = 'postgres:17.6-bookworm'
NAME = 'eyra-queue-test-' + uuid.uuid4().hex[:12]
ENV = {key: value for key, value in os.environ.items()
       if key not in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH')}
OWNER = '00000000-0000-4000-8000-000000000001'
OTHER = '00000000-0000-4000-8000-000000000002'
REQUEST = '10000000-0000-4000-8000-000000000001'
LEASES = ['20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002']
BOOTSTRAP = """
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
create schema auth;
create table auth.users(id uuid primary key);
grant usage on schema auth,public to supabase_auth_admin;
grant select(id),delete on auth.users to supabase_auth_admin;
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
    schema = (ROOT / 'docs/eyra-queue-schema-proposal.sql').read_text()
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
        sql(BOOTSTRAP + schema)
        sql(f"insert into auth.users values ('{OWNER}'), ('{OTHER}');")
        require(sql("select relrowsecurity from pg_class where oid='public.eyra_queue_jobs'::regclass;"),
                't', 'RLS enabled on proposed table')
        for role in ('anon', 'authenticated'):
            for verb in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'):
                require(sql(f"select has_table_privilege('{role}','public.eyra_queue_jobs','{verb}');"),
                        'f', f'{role} has no {verb} grant')
            sql(f'set role {role}; select * from public.eyra_queue_jobs;', '42501')
        print('PASS: direct browser-role reads refused', flush=True)
        for verb in ('SELECT', 'INSERT', 'UPDATE'):
            require(sql(f"select has_table_privilege('service_role','public.eyra_queue_jobs','{verb}');"),
                    't', f'service role has {verb} grant')
        require(sql("select has_table_privilege('service_role','public.eyra_queue_jobs','DELETE');"),
                'f', 'service role has no DELETE grant')
        def insert(user, tool='tasks.list', status='awaiting_approval', version=0):
            return f"""insert into public.eyra_queue_jobs
                (user_id,request_id,tool,not_before_ms,status,version)
                values ('{user}','{REQUEST}','{tool}',1000,'{status}',{version});"""
        service(insert(OWNER))
        service(insert(OTHER))
        sql('set role service_role; ' + insert(OWNER), '23505')
        print('PASS: duplicate owner/request rejected; same request across owners allowed', flush=True)
        sql('set role service_role; ' + insert(OWNER, 'project.create').replace(REQUEST, LEASES[0]), '23514')
        sql('set role service_role; ' + insert(OWNER, status='running').replace(REQUEST, LEASES[0]), '23514')
        sql('set role service_role; ' + insert(OWNER, version=-1).replace(REQUEST, LEASES[0]), '23514')
        sql('set role service_role; ' + insert(LEASES[0]), '23503')
        print('PASS: invalid tool, lease shape, version and unknown owner rejected', flush=True)
        for status in ('queued','completed','cancelled','needs_review'):
            sql('set role service_role; ' + insert(OWNER, status=status).replace(REQUEST, LEASES[0]), '23514')
        sql('set role service_role; ' + insert(OWNER, version=1).replace(REQUEST, LEASES[0]), '23514')
        target = f" where user_id='{OWNER}' and request_id='{REQUEST}';"
        for change in (
            "status='completed',version=1",
            "status='queued',version=2",
            "status='queued',version=1,tool='project.list'",
            "status='queued',version=1,not_before_ms=2000",
            f"status='queued',version=1,request_id='{LEASES[0]}'",
        ):
            sql('set role service_role; update public.eyra_queue_jobs set ' + change + target, '23514')
        require(service("select status || ':' || version from public.eyra_queue_jobs" + target),
                'awaiting_approval:0', 'rejected writes preserve queue state')
        require(service(f"""update public.eyra_queue_jobs set status='queued',version=1
            where user_id='{OWNER}' and request_id='{REQUEST}' and status='awaiting_approval' and version=0
            returning status;"""), 'queued', 'approval CAS')
        sql("set role service_role; update public.eyra_queue_jobs set status='completed',version=2" + target, '23514')
        sql(f"set role service_role; update public.eyra_queue_jobs set status='running',version=2,lease_id='{LEASES[0]}',lease_until_ms=1000" + target, '23514')
        barrier = Barrier(2, timeout=15)
        def claim(lease):
            barrier.wait()
            return service(f"""update public.eyra_queue_jobs
                set status='running',version=2,lease_id='{lease}',lease_until_ms=61000
                where user_id='{OWNER}' and request_id='{REQUEST}' and status='queued' and version=1
                returning lease_id;""")
        with ThreadPoolExecutor(max_workers=2) as pool:
            receipts = list(pool.map(claim, LEASES))
        winners = [receipt for receipt in receipts if receipt]
        if len(winners) != 1 or winners[0] not in LEASES:
            raise AssertionError('Expected exactly one successful CAS: ' + repr(receipts))
        print('PASS: two independent database sessions yield exactly one claim', flush=True)
        require(service(f"select status || ':' || version from public.eyra_queue_jobs where user_id='{OTHER}' and request_id='{REQUEST}';"),
                'awaiting_approval:0', 'owner predicate preserves other owner row')
        require(service(f"""update public.eyra_queue_jobs set status='completed',version=3,lease_id=null,lease_until_ms=null
            where user_id='{OWNER}' and request_id='{REQUEST}' and status='running' and version=2 and lease_id='{winners[0]}'
            returning status;"""), 'completed', 'terminal CAS')
        require(service(f"""update public.eyra_queue_jobs set status='queued',version=3
            where user_id='{OWNER}' and request_id='{REQUEST}' and status='running' and version=2
            returning status;"""), '', 'stale terminal transition rejected')
        for change in ("status='queued',version=4", "status='completed',version=4", "status='needs_review',version=4"):
            sql('set role service_role; update public.eyra_queue_jobs set ' + change + target, '23514')
        require(service("select status || ':' || version from public.eyra_queue_jobs" + target),
                'completed:3', 'terminal jobs cannot reopen or rewrite')
        require(sql("select has_table_privilege('supabase_auth_admin','public.eyra_queue_jobs','SELECT');"), 'f', 'Auth cannot read queue table')
        require(sql("select has_column_privilege('supabase_auth_admin','public.eyra_queue_jobs','user_id','SELECT');"), 't', 'Auth can read cascade key')
        sql("set role supabase_auth_admin; select request_id from public.eyra_queue_jobs;", '42501')
        require(sql("set role supabase_auth_admin; delete from public.eyra_queue_jobs returning user_id;"), '', 'direct Auth deletion denied by RLS')
        require(sql(f"set role supabase_auth_admin; delete from auth.users where id='{OWNER}' returning id;"), OWNER, 'restricted Auth cascade')
        require(sql("select count(*) from public.eyra_queue_jobs;"), '1', 'account deletion cascades only its queue rows')
        print('PASS: disposable queue proposal preflight complete.', flush=True)
    finally:
        docker('rm', '-f', NAME, capture_output=True)

if __name__ == '__main__':
    main()
