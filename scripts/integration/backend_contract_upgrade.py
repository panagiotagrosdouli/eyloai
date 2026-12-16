"""Exercise the contract upgrade on a clone of the disposable pre-contract database."""
import json
import subprocess


def verify_backend_upgrade(root, pending, execute):
    """execute accepts SQL for the disposable clone only; each call is a new session."""
    contract_sql = (root / 'scripts/backend-contract-readiness.sql').read_text()
    author = 'd0000000-0000-4000-8000-000000000001'
    reviewer = 'd0000000-0000-4000-8000-000000000002'
    outsider = 'd0000000-0000-4000-8000-000000000004'
    fixture = (root / 'tests/integration/pre-contract-snapshots-postgres.sql').read_text()
    # Commit the historical records BEFORE either upgrade attempt.
    execute(f"begin;\n{fixture}\ninsert into auth.users(id) values ('{outsider}');\ncommit;")

    def contract():
        report = json.loads(execute(contract_sql))
        result = subprocess.check_output([
            'node', '--input-type=module', '-e',
            "import {evaluateBackendContract as check} from './scripts/check-backend-contract-readiness.mjs';"
            "let data='';for await(const part of process.stdin)data+=part;"
            "process.stdout.write(JSON.stringify(check(JSON.parse(data))));",
        ], cwd=root, input=json.dumps(report), text=True)
        return json.loads(result)

    def records():
        # The authorization backfill can legitimately change updated_date.
        # Compare every other pre-existing field, including ID and content.
        return json.loads(execute(f"""
            select jsonb_agg(to_jsonb(s) - 'authorization_connection_id' - 'request_id' - 'updated_date' order by id)
            from public.eylo_peer_submissions s where user_id = '{author}';
        """))

    before = contract()
    if before['metadata_passed'] or before['production_authorized'] or len(before['failures']) != 14:
        raise AssertionError('Expected exactly 14 missing pre-upgrade contracts')
    original = records()
    if not isinstance(original, list) or len(original) != 2 or {row['content'] for row in original} != {
        'Preserve active manuscript', 'Preserve detached manuscript',
    }:
        raise AssertionError('Committed historical fixture is incomplete')
    migration_sql = '\n'.join((root / 'supabase/migrations' / name).read_text() for name in pending)
    try:
        execute('begin;\n' + migration_sql + '\nselect 1/0;\ncommit;')
    except subprocess.CalledProcessError as error:
        if '22012' not in (error.stderr or ''):
            raise AssertionError('Upgrade did not reach the intended failure injection') from error
    else:
        raise AssertionError('Injected upgrade failure unexpectedly succeeded')
    if contract() != before or records() != original:
        raise AssertionError('Failed upgrade changed the committed historical records or contracts')
    if execute("select to_regclass('private.eylo_supervision_revision_counters') is null;") != 't':
        raise AssertionError('Failed upgrade left a private revision counter table')

    execute('begin;\n' + migration_sql + '\ncommit;')
    if contract() != {'metadata_passed': True, 'failures': [], 'production_authorized': False}:
        raise AssertionError('Committed upgrade did not establish all 14 contracts')
    if records() != original:
        raise AssertionError('Committed upgrade changed historical manuscript fields')
    binding = json.loads(execute(f"""
        select jsonb_object_agg(content, authorization_connection_id)
        from public.eylo_peer_submissions where user_id = '{author}';
    """))
    if binding != {'Preserve active manuscript': 'd0000000-0000-4000-8000-000000000003',
                   'Preserve detached manuscript': None}:
        raise AssertionError('Historical authorization binding is incorrect')
    counter = execute(f"""
        select manuscript_key, last_version from private.eylo_supervision_revision_counters
        where author_id = '{author}' order by manuscript_key;
    """)
    if counter != 'active|3':
        raise AssertionError('Historical revision allocation is incorrect')
    for identity, expected in [(author, '2'), (reviewer, '1'), (outsider, '0')]:
        visible = execute(f"""
            begin;
            set local role authenticated;
            set local request.jwt.claim.sub = '{identity}';
            select count(*) from public.eylo_peer_submissions where user_id = '{author}';
            rollback;
        """)
        if visible != expected:
            raise AssertionError('Post-upgrade manuscript isolation failed for synthetic identity')
    print('PASS: committed historical manuscripts survive failed and successful contract upgrade; '
          '14 contracts, revision counter and three-account read isolation verified.', flush=True)
