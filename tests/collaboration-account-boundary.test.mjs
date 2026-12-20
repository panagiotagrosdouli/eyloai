import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8',
);

test('collaboration tools bind each workspace instance to the current account', () => {
  assert.match(source, /const \{ user \} = useAuth\(\)/);
  assert.match(source, /Object\.hasOwn\(TOOLS, tool\) && user\?\.id/);
  assert.match(source, /key=\{\x60\$\{tool\}\/\$\{user\.id\}\x60\}/);
  assert.match(source, /ownerId=\{user\.id\}/);
});

test('collaboration loader rejects an out-of-date session before querying private membership data', () => {
  const guard = source.indexOf('session.user.id !== ownerId');
  const tables = source.indexOf('const tables = [', guard);
  assert.ok(guard > 0 && tables > guard, 'owner guard must precede the first collaboration table read');
  assert.match(source, /\}, \[config, tool, ownerId\]\)/);
  assert.match(source, /alive\.current = false/);
});

test('community feed pages old posts without a fixed 1,000-row ceiling', () => {
  assert.match(source, /\.range\(0, 49\)/);
  assert.match(source, /Load older posts/);
  assert.match(source, /\.range\(start, start \+ 49\)/);
  assert.match(source, /communityOffset\.current = start \+ page\.length/);
  assert.match(source, /session\.user\.id !== ownerId/);
  assert.match(source, /\.\.\.\(current\.eylo_community_posts \|\| \[\]\), \.\.\.page/);
});

test('peer review note selection verifies the authenticated account at the entity boundary', () => {
  assert.match(source, /base44\.entities\.Note\.list\("-updated_date", 1000, ownerId\)/);
});

 test("collaboration mutations revalidate owner and require a confirmed directory profile change", () => {
  const perform = source.slice(source.indexOf("const perform ="), source.indexOf("const insert ="));
  assert.ok(perform.indexOf("session.user.id !== ownerId") < perform.indexOf("await action()"));
  assert.match(perform, /!alive\.current \|\| session\.user\.id !== ownerId \|\| user\?\.id !== ownerId/);
  assert.match(source, /query\.select\("user_id,visible,display_name,about"\)\.maybeSingle\(\)/);
  assert.match(source, /requireDirectoryReceipt\(confirmed, ownerId, patch\)/);
});


test('collaboration actions acquire synchronous locks and reject stale community pages',()=>{
 assert.match(source,/if \(mutationRef.current \|\| loadingRef.current \|\| pagingRef.current\) return/);
 assert.match(source,/!alive.current \|\| epoch !== loadEpoch.current/);
 assert.match(source,/requireCollaborationUpdate\(changed, row, patch\)/);
});
