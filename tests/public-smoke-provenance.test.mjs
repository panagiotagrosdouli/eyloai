import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const expected = 'a'.repeat(40);
const stale = 'b'.repeat(40);

test('public smoke requires both browser and server release identity when given a SHA', async (t) => {
  let manifest = expected;
  let deployment = expected;
  let verified = true;
  let missingRoute = null;
  const visited = new Set();
  const server = createServer((request, response) => {
    visited.add(request.url);
    if (request.url === missingRoute) { response.statusCode = 404; return response.end('Missing'); }
    switch (request.url) {
      case '/release.json':
        return response.end(JSON.stringify({ release: 'fixture', git_commit: manifest }));
      case '/api/deployment-status':
        return response.end(JSON.stringify({ deployment_sha: deployment, provenance_verified: verified }));
      case '/api/capabilities':
        return response.end(JSON.stringify({
          ai: true, contact: false, billing: false,
          scheduled_monitoring: false, institution_analytics: false,
        }));
      case '/robots.txt':
        return response.end('User-agent: *');
      default:
        return response.end('<html><div id="root"></div></html>');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  const run = (sha = expected) => exec(process.execPath, ['scripts/smoke-public.mjs', url], {
    env: { ...process.env, EYLO_EXPECTED_GIT_SHA: sha },
  });

  assert.match((await run()).stdout, /PASS Server deployment commit/);
  for (const route of ["/academics","/account-deletion","/auth/callback","/careers","/company","/company/what-we-do","/contact","/find-phd","/find-researchers","/offline","/plans","/reset-password","/search","/start"]) assert.ok(visited.has(route), 'Missing public HTTP probe: ' + route);
  missingRoute = '/contact';
  await assert.rejects(run(), /FAIL Contact: HTTP 404/);
  missingRoute = null;
  deployment = stale;
  await assert.rejects(run(), /Server provenance does not identify expected commit/);
  deployment = expected;
  manifest = stale;
  await assert.rejects(run(), /Release manifest does not identify expected commit/);
  manifest = expected;
  verified = false;
  await assert.rejects(run(), /Server provenance does not identify expected commit/);
  await assert.rejects(run('main'), /must be a 40-character commit SHA/);
  assert.doesNotMatch((await run('')).stdout, /Server deployment commit/);
});
