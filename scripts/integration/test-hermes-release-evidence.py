"""Exercise the actual release evidence shell with a synthetic gh API, never a network call."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / '.github/workflows/hermes-release-evidence.yml'
SHA = 'a' * 40
REPO = 'example/eylo'
SUCCESS = 'CI evidence complete only.'
MOCK = '''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
state = Path(os.environ['FIXTURE_STATE'])
scenario = os.environ['FIXTURE_SCENARIO']
sha = 'a' * 40
repo = 'example/eylo'
assert sys.argv[1] == 'api'
url = sys.argv[2]
if url == f'repos/{repo}/branches/main':
    seen = state.exists()
    state.touch()
    print('b' * 40 if seen and scenario == 'moving-main' else sha)
    sys.exit(0)
assert url.startswith(f'repos/{repo}/actions/workflows/')
assert url.endswith(f'/runs?event=push&head_sha={sha}&branch=main&per_page=100')
workflow = url.split('/workflows/')[1].split('/')[0]
assert workflow in ('build.yml', 'quality.yml', 'eylo-quality.yml')
run = dict(id=1, run_attempt=1, created_at='2026-01-01T00:00:00Z',
           event='push', head_branch='main', head_sha=sha,
           repository={'full_name': repo}, head_repository={'full_name': repo},
           path=f'.github/workflows/{workflow}@refs/heads/main',
           status='completed', conclusion='success')
runs = [run]
if workflow == 'quality.yml':
    if scenario == 'canceled': run['conclusion'] = 'cancelled'
    elif scenario == 'failed': run['conclusion'] = 'failure'
    elif scenario == 'rerun': runs.append(dict(run, run_attempt=2, status='in_progress', conclusion=None))
    elif scenario == 'newer': runs.append(dict(run, id=2, created_at='2026-01-02T00:00:00Z', conclusion='failure'))
    elif scenario == 'sha': run['head_sha'] = 'b' * 40
    elif scenario == 'repository': run['head_repository'] = {'full_name': 'other/eylo'}
    elif scenario == 'path': run['path'] = '.github/workflows/other.yml'
    elif scenario == 'event': run['event'] = 'pull_request'
    elif scenario == 'branch': run['head_branch'] = 'feature'
    elif scenario == 'missing': runs = []
    elif scenario == 'api-error': sys.exit(42)
    elif scenario == 'malformed': print('{not-json'); sys.exit(0)
print(json.dumps({'total_count': 2 if workflow == 'quality.yml' and scenario == 'truncated' else len(runs), 'workflow_runs': runs}))
'''


def shell_source():
    # Read the single named step from source; fail if its layout changes.
    source = WORKFLOW.read_text()
    marker = '        run: |\n'
    if source.count(marker) != 1:
        raise AssertionError('Expected exactly one evidence shell block')
    block = source.split(marker, 1)[1]
    if any(line.strip() and not line.startswith('          ') for line in block.splitlines()):
        raise AssertionError('Unexpected workflow shell layout')
    return textwrap.dedent(block)


class EvidenceTests(unittest.TestCase):
    def run_case(self, scenario, expected=SHA, ref='refs/heads/main'):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            stub = folder / 'gh'
            stub.write_text(MOCK)
            stub.chmod(0o700)
            summary = folder / 'summary'
            env = dict(PATH=str(folder) + os.pathsep + os.environ['PATH'],
                       GITHUB_REPOSITORY=REPO, GITHUB_REF=ref, GITHUB_SHA=SHA,
                       EXPECTED_SHA=expected, GITHUB_STEP_SUMMARY=str(summary),
                       FIXTURE_SCENARIO=scenario, FIXTURE_STATE=str(folder / 'state'))
            result = subprocess.run(['bash', '-c', shell_source()], env=env,
                                    capture_output=True, text=True, timeout=15)
            report = summary.read_text() if summary.exists() else ''
            if scenario == 'success' and expected == SHA and ref == 'refs/heads/main':
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn(SUCCESS, report)
            else:
                self.assertNotEqual(result.returncode, 0, scenario)
                self.assertNotIn(SUCCESS, report)
            return result

    def test_success(self): self.run_case('success')
    def test_negative_controls(self):
        for scenario in ('canceled', 'failed', 'rerun', 'newer', 'sha', 'repository',
                         'path', 'event', 'branch', 'missing', 'truncated',
                         'moving-main', 'api-error', 'malformed'):
            with self.subTest(scenario=scenario): self.run_case(scenario)

    def test_bad_dispatch(self):
        self.run_case('success', expected='b' * 40)
        self.run_case('success', expected='a' * 7)
        self.run_case('success', ref='refs/heads/feature')


if __name__ == '__main__':
    for binary in ('bash', 'jq'):
        if shutil.which(binary) is None:
            sys.exit(f'Required fixture tool missing: {binary}')
    print('Workflow SHA-256:', hashlib.sha256(WORKFLOW.read_bytes()).hexdigest(), flush=True)
    unittest.main(verbosity=2)
