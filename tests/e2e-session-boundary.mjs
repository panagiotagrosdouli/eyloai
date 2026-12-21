import { viteCli } from './fixtures/vite-cli.mjs';
// Actual browser + Supabase client, synthetic HTTP only. No hosted accounts.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';

const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const sb = 'https://eylo-session-fixture.supabase.co';
const users = ['a', 'b'].map((name, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index + 1}`,
  email: `${name}@example.org`, aud: 'authenticated', role: 'authenticated',
  app_metadata: { provider: 'email' }, user_metadata: {},
}));
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: sb, VITE_SUPABASE_ANON_KEY: 'session-public-fixture' }, stdio: 'ignore',
});
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch { /* starting */ }
    if (attempt === 99 || server.exitCode !== null) throw new Error('Session fixture server did not start');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let logoutCalls = 0, privateCalls = 0, refreshCalls = 0;
    await context.route(`${sb}/**`, route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.pathname.endsWith('/token')) {
        const body = request.postDataJSON();
        const user = body.email ? users.find(user => user.email === body.email) : users.find(user => body.refresh_token === `refresh-${user.id}`);
        assert.ok(user, 'Only fixture identities can authenticate');
        if (!body.email) refreshCalls++;
        return json(route, { user, access_token: `token-${user.id}`, refresh_token: `refresh-${user.id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 });
      }
      if (url.pathname.endsWith('/user')) {
        const user = users.find(user => request.headers().authorization === `Bearer token-${user.id}`);
        return json(route, user || {}, user ? 200 : 401);
      }
      if (url.pathname.endsWith('/logout')) { logoutCalls++; return json(route, {}); }
      return json(route, []);
    });
    await context.route('**/api/capabilities', route => json(route, { ai: false, billing: false }));
    await page.goto(origin + '/');
    const invalidRenewals = await page.evaluate(async () => {
      const { getUsableSession, requireSupabase } = await import('/src/lib/supabaseClient.js');
      const { auth } = requireSupabase();
      const original = auth.refreshSession;
      const results = [];
      try {
        for (const expires_at of [0, Math.floor(Date.now() / 1000) - 1, 'invalid']) {
          auth.refreshSession = async () => ({
            data: { session: { access_token: 'fixture', user: { id: 'alice' }, expires_at } },
            error: null,
          });
          try {
            await getUsableSession({ forceRefresh: true });
            results.push('accepted');
          } catch (error) {
            results.push(error.code);
          }
        }
      } finally {
        auth.refreshSession = original;
      }
      return results;
    });
    assert.deepEqual(invalidRenewals, Array(3).fill('AUTHENTICATION_REQUIRED'));
    const signIn = email => page.evaluate(async email => {
      const { requireSupabase } = await import('/src/lib/supabaseClient.js');
      const result = await requireSupabase().auth.signInWithPassword({ email, password: 'Synthetic-fixture-only' });
      if (result.error) throw result.error;
    }, email);
    for (const [kind, path] of [['shared', '/api/session-boundary-fixture'], ['eyra', '/api/eyra'], ['billing', '/api/billing']]) {
      let release;
      const held = new Promise(resolve => { release = resolve; });
      await context.route(`**${path}`, async route => {
        privateCalls++;
        assert.equal(route.request().headers().authorization, `Bearer token-${users[0].id}`);
        await held;
        await json(route, { private: 'owner-a only' }, 401).catch(() => {});
      });
      await signIn(users[0].email);
      const requestStarted = page.waitForRequest(request => new URL(request.url()).pathname === path);
      await page.evaluate(async kind => {
        const { protectedApiFetch } = await import('/src/lib/protected-api.js');
        const { invokeEyra } = await import('/src/lib/eyra-intelligence.js');
        const { startCheckout } = await import('/src/lib/billing.js');
        const pending = kind === 'eyra' ? invokeEyra({ prompt: 'owner-a private research' })
          : kind === 'billing' ? startCheckout('pro')
            : protectedApiFetch('/api/session-boundary-fixture', { method: 'POST', body: 'owner-a research' });
        window.fixtureResult = pending.then(() => ({ leaked: true }), error => ({ code: error.code }));
      }, kind);
      await requestStarted;
      await signIn(users[1].email);
      release();
      assert.deepEqual(await page.evaluate(() => window.fixtureResult), { code: 'SESSION_CHANGED' }, kind);
      await context.unroute(`**${path}`);
    }
    assert.equal(privateCalls, 3, 'Each caller sends once, never replays under the second account');
    assert.equal(refreshCalls, 0, 'No refresh after an account boundary');
    assert.deepEqual(await page.evaluate(async () => {
      const { invalidateAuthentication, requireSupabase } = await import('/src/lib/supabaseClient.js');
      const error = await invalidateAuthentication(undefined, 'obsolete-owner-a-token');
      const { data } = await requireSupabase().auth.getSession();
      return { code: error.code, userId: data.session?.user?.id };
    }), { code: 'SESSION_CHANGED', userId: users[1].id });
    assert.equal(logoutCalls, 0, 'A delayed failure must not sign out the new account');
    let retryCalls = 0;
    await context.route('**/api/session-refresh-fixture', route => {
      retryCalls++;
      assert.equal(route.request().headers().authorization, `Bearer token-${users[1].id}`);
      assert.equal(route.request().headers()['x-fixture'], 'preserved');
      return json(route, { ok: true }, retryCalls === 1 ? 401 : 200);
    });
    assert.equal(await page.evaluate(async () => {
      const { protectedApiFetch } = await import('/src/lib/protected-api.js');
      const response = await protectedApiFetch('/api/session-refresh-fixture', { headers: new Headers({ 'x-fixture': 'preserved' }) });
      await response.json();
      return response.status;
    }), 200);
    assert.equal(retryCalls, 2);
    assert.equal(refreshCalls, 1, 'Same-account refresh still works');

    // Discovery has separate AI phases. Keep the initiating owner across
    // both requests, even if a different account signs in between them.
    let discoveryAiCalls = 0;
    await signIn(users[0].email);
    await context.route('**/api/eyra', async route => {
      discoveryAiCalls++;
      assert.equal(route.request().headers().authorization, `Bearer token-${users[0].id}`);
      const body = route.request().postDataJSON();
      assert.equal(body.prompt, 'Synthetic discovery analysis');
      assert.equal(Object.hasOwn(body, 'expected_user_id'), false, 'Owner binding is client-side, not a trusted request-body field');
      return json(route, { text: 'Synthetic analysis complete' });
    });
    try {
      assert.equal(await page.evaluate(async ownerId => {
        const { invokeEyra } = await import('/src/lib/eyra-intelligence.js');
        return invokeEyra({ prompt: 'Synthetic discovery analysis', expected_user_id: ownerId });
      }, users[0].id), 'Synthetic analysis complete');
      await signIn(users[1].email);
      assert.deepEqual(await page.evaluate(async ownerId => {
        const { invokeEyra } = await import('/src/lib/eyra-intelligence.js');
        try {
          await invokeEyra({ prompt: 'Synthetic discovery evidence review', expected_user_id: ownerId });
          return { leaked: true };
        } catch (error) { return { code: error.code }; }
      }, users[0].id), { code: 'SESSION_CHANGED' });
      assert.equal(discoveryAiCalls, 1, 'Only analysis reaches the synthetic endpoint; foreign review never sends');
      assert.equal(logoutCalls, 0, 'Rejecting the old owner must not sign out the new one');
      assert.equal(refreshCalls, 1, 'Rejecting the old owner must not refresh another account');
    } finally {
      await context.unroute('**/api/eyra');
    }

    // Chromium can mask stream errors as TypeError in native Response.json().
    // Exercise the real transport module in the browser without live network.
    assert.deepEqual(await page.evaluate(async () => {
      const { sessionRequest, readProtectedJson, assertProtectedResponseActive } =
        await import('/src/lib/auth/sessionRequest.mjs');
      const results = [];
      for (const boundary of ['account', 'caller']) {
        const owner = { user: { id: 'fixture-owner-a' }, access_token: 'fixture-token' };
        let listener, cancelled = false, cleanups = 0;
        const caller = new AbortController();
        const response = await sessionRequest('/synthetic-body-only', { signal: caller.signal }, {
          auth: {
            getSession: async () => ({ data: { session: owner } }),
            onAuthStateChange: callback => {
              listener = callback;
              return { data: { subscription: { unsubscribe: () => { cleanups++; } } } };
            },
          },
          getUsableSession: async () => owner,
          invalidateAuthentication: async () => { throw new Error('Unexpected invalidation'); },
          fetchImpl: async () => new Response(new ReadableStream({ cancel() { cancelled = true; } })),
          expectedUserId: owner.user.id,
        });
        const pending = readProtectedJson(response).then(() => 'unexpected success', error => typeof error.code === 'string' ? error.code : error.name);
        if (boundary === 'account') listener('SIGNED_IN', { user: { id: 'fixture-owner-b' } });
        else caller.abort();
        const code = await pending;
        let guard;
        try { assertProtectedResponseActive(response); } catch (error) { guard = typeof error.code === 'string' ? error.code : error.name; }
        results.push({ code, guard, cancelled, cleanups });
      }
      return results;
    }), [
      { code: 'SESSION_CHANGED', guard: 'SESSION_CHANGED', cancelled: true, cleanups: 1 },
      { code: 'AbortError', guard: 'AbortError', cancelled: true, cleanups: 1 },
    ]);

    // Real browser account-switch regression for public EYLO Home. Unscoped
    // legacy localStorage must not disclose prior users' saved research.
    const researchPage = await context.newPage();
    researchPage.on('pageerror', error => errors.push(error.message));
    await researchPage.goto(origin + '/search');
    const projectEntry = researchPage.getByRole('link', { name: 'Create research project', exact: true });
    const assertProjectEntry = async () => {
      await projectEntry.waitFor({ state: 'visible' });
      assert.equal(await projectEntry.count(), 1, 'Exactly one responsive project entry is accessible');
      assert.equal(await projectEntry.getAttribute('href'), '/projects?new=1');
    };
    await assertProjectEntry();
    await researchPage.evaluate(async ownerIds => {
      const { discoveryBrowserScope, writeDiscoveryBrowserList } =
        await import('/src/lib/discovery-browser-storage.mjs');
      const stores = { local: window.localStorage, session: window.sessionStorage };
      for (const [index, ownerId] of ownerIds.entries()) {
        const owner = discoveryBrowserScope('authenticated', ownerId);
        writeDiscoveryBrowserList(owner, 'saved', [{
          id: 'browser-e2e-' + index,
          title: index === 0 ? 'A-only research paper' : 'B-only research paper',
          authors: 'Fixture author',
        }], stores);
      }
      window.localStorage.setItem('eylo-public-saved-papers-v1',
        JSON.stringify([{ title: 'Unscoped legacy private research' }]));
    }, users.map(user => user.id));
    await researchPage.reload();
    await assertProjectEntry();
    const openSaved = () => researchPage.locator('button:visible').filter({ hasText: /saved/i }).first().click();
    await openSaved();
    await researchPage.getByRole('heading', { name: 'B-only research paper' }).waitFor();
    assert.equal(await researchPage.getByRole('heading', { name: 'A-only research paper' }).count(), 0);
    assert.equal(await researchPage.getByText('Unscoped legacy private research').count(), 0);

    await researchPage.evaluate(async email => {
      const { requireSupabase } = await import('/src/lib/supabaseClient.js');
      const result = await requireSupabase().auth.signInWithPassword({
        email, password: 'Synthetic-fixture-only',
      });
      if (result.error) throw result.error;
    }, users[0].email);
    await researchPage.getByRole('heading', { name: 'A-only research paper' }).waitFor();
    assert.equal(await researchPage.getByRole('heading', { name: 'B-only research paper' }).count(), 0);

    await researchPage.evaluate(async () => {
      const { requireSupabase } = await import('/src/lib/supabaseClient.js');
      const result = await requireSupabase().auth.signOut();
      if (result.error) throw result.error;
    });
    const guestSaved = researchPage.getByRole('region', { name: 'Saved papers', exact: true });
    await guestSaved.getByText('Bookmark a paper from your research results to see it here.', { exact: true }).waitFor({ state: 'visible' });
    const guestEntry = researchPage.getByRole('link', { name: 'Save research', exact: true });
    await guestEntry.waitFor({ state: 'visible' });
    assert.equal(await guestEntry.count(), 1);
    const guestSignup = new URL(await guestEntry.getAttribute('href'), origin);
    assert.equal(guestSignup.pathname, '/register');
    assert.equal(new URL(guestSignup.searchParams.get('from'), origin).pathname, '/projects');
    assert.equal(await researchPage.getByRole('link', { name: 'Open Library', exact: true }).count(), 0);
    assert.equal(await researchPage.getByText('Unscoped legacy private research').count(), 0);
    assert.equal(await researchPage.getByRole('heading', { name: 'A-only research paper' }).count(), 0);
    assert.equal(await researchPage.getByRole('heading', { name: 'B-only research paper' }).count(), 0);
    await researchPage.close();

    // Public EYLO Academics keeps source-backed profiles available to both
    // signed-in and guest users, while owner drafts never cross an account.
    await signIn(users[1].email);
    const academicsPage = await context.newPage();
    academicsPage.on('pageerror', error => errors.push(error.message));
    await academicsPage.goto(origin + '/academics');
    await academicsPage.getByRole('heading', { name: 'Find researchers.' }).waitFor();
    assert.equal(new URL(academicsPage.url()).pathname, '/academics',
      'Authenticated users should stay on independent EYLO academic discovery');
    await academicsPage.evaluate(async ownerIds => {
      const { discoveryBrowserScope, writeDiscoveryBrowserList } =
        await import('/src/lib/discovery-browser-storage.mjs');
      const stores = { local: window.localStorage, session: window.sessionStorage };
      for (const [index, ownerId] of ownerIds.entries()) {
        writeDiscoveryBrowserList(discoveryBrowserScope('authenticated', ownerId), 'outreach', [{
          key: 'outreach-fixture-' + index,
          name: index === 0 ? 'A-only academic outreach' : 'B-only academic outreach',
          topic: 'Private doctoral enquiry',
          email: index === 0 ? 'a@university.example' : 'b@university.example',
          draft: index === 0 ? 'Owner A private idea' : 'Owner B private idea',
          status: 'draft',
        }], stores);
      }
      window.localStorage.setItem('eylo-outreach-drafts-v1',
        JSON.stringify([{ key: 'legacy', name: 'Unscoped legacy professor', topic: 'Old private idea' }]));
    }, users.map(user => user.id));
    await academicsPage.reload();
    await academicsPage.getByRole('heading', { name: 'Find researchers.' }).waitFor();
    await academicsPage.getByText('B-only academic outreach').waitFor();
    assert.equal(await academicsPage.getByText('A-only academic outreach').count(), 0);
    assert.equal(await academicsPage.getByText('Unscoped legacy professor').count(), 0);

    await academicsPage.evaluate(async email => {
      const { requireSupabase } = await import('/src/lib/supabaseClient.js');
      const result = await requireSupabase().auth.signInWithPassword({
        email, password: 'Synthetic-fixture-only',
      });
      if (result.error) throw result.error;
    }, users[0].email);
    await academicsPage.getByText('A-only academic outreach').waitFor();
    assert.equal(await academicsPage.getByText('B-only academic outreach').count(), 0);
    await academicsPage.evaluate(async () => {
      const { requireSupabase } = await import('/src/lib/supabaseClient.js');
      const result = await requireSupabase().auth.signOut();
      if (result.error) throw result.error;
    });
    await academicsPage.getByRole('heading', { name: 'Your research inquiries' }).waitFor({ state: 'detached' });
    assert.equal(await academicsPage.getByText('A-only academic outreach').count(), 0);
    assert.equal(await academicsPage.getByText('B-only academic outreach').count(), 0);
    await academicsPage.close();

    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px: shared API, EYRA and Checkout callers cancel on account switch; no replay/sign-out, same-account refresh works. Actual Supabase client, synthetic HTTP; no live model/payment or hosted RLS claim.`);
  }
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
