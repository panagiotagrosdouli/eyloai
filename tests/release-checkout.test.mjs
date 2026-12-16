import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { releaseCheckoutIssues, requireCleanReleaseCheckout } from '../scripts/release-checkout.mjs';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'eylo-clean-release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
  git('init','-q');
  git('config','user.name','Release fixture');
  git('config','user.email','fixture@example.invalid');
  git('config','commit.gpgsign','false');
  writeFileSync(join(cwd,'source.js'),'export const version = 1;\n');
  writeFileSync(join(cwd,'.gitignore'),'dist/\n');
  git('add','.');
  git('commit','-qm','Reviewed source');
  return { cwd, git, sha: git('rev-parse','HEAD') };
}
const ready = {decision:'READY_FOR_OWNER_REVIEW',production_authorized:false};
test('clean exact checkout preserves owner review but never authorizes production', t => {
  const {cwd,sha}=fixture(t);
  mkdirSync(join(cwd,'dist'));
  writeFileSync(join(cwd,'dist','build.js'),'ignored build');
  assert.deepEqual(releaseCheckoutIssues(sha,cwd),[]);
  assert.deepEqual(requireCleanReleaseCheckout(ready,sha,cwd),{...ready,checkout_issues:[]});
});
test('unstaged and staged source changes block otherwise compatible evidence', t => {
  const {cwd,git,sha}=fixture(t);
  writeFileSync(join(cwd,'source.js'),'export const version = 2;\n');
  for(const stage of [false,true]) {
    if(stage) git('add','source.js');
    const result=requireCleanReleaseCheckout(ready,sha,cwd);
    assert.equal(result.decision,'NO-GO');
    assert.match(result.checkout_issues[0],/staged, unstaged or untracked/);
  }
});
test('untracked files and changed HEAD cannot be approved', t => {
  const {cwd,git,sha}=fixture(t);
  const added=join(cwd,'unexpected.js');
  writeFileSync(added,'unreviewed');
  assert.equal(requireCleanReleaseCheckout(ready,sha,cwd).decision,'NO-GO');
  git('add','unexpected.js');git('commit','-qm','Different commit');
  assert.match(releaseCheckoutIssues(sha,cwd)[0],/no longer matches/);
});
test('invalid SHA, wrong directory and missing repository fail closed; existing NO-GO is preserved', t => {
  const {cwd,sha}=fixture(t);
  mkdirSync(join(cwd,'subdir'));
  assert.match(releaseCheckoutIssues(sha,join(cwd,'subdir'))[0],/repository root/);
  assert.match(releaseCheckoutIssues('invalid',cwd)[0],/Invalid/);
  assert.equal(requireCleanReleaseCheckout(ready,sha,join(cwd,'missing')).decision,'NO-GO');
  const negative={decision:'NO-GO',production_authorized:false,identity_issues:['Original failure']};
  assert.equal(requireCleanReleaseCheckout(negative,sha,cwd),negative);
});

test('index flags that hide tracked changes block release review', async t => {
  for (const flag of ['--assume-unchanged', '--skip-worktree']) {
    await t.test(flag, sub => {
      const {cwd,git,sha}=fixture(sub);
      git('update-index',flag,'source.js');
      assert.match(releaseCheckoutIssues(sha,cwd)[0],/assume-unchanged or skip-worktree/);
      writeFileSync(join(cwd,'source.js'),'export const version = 2;\n');
      assert.equal(git('status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none'),'');
      assert.equal(requireCleanReleaseCheckout(ready,sha,cwd).decision,'NO-GO');
    });
  }
});
