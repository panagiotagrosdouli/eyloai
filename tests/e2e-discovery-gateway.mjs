import { viteCli } from './fixtures/vite-cli.mjs';
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import path from "node:path";
import { chromium } from "playwright";

const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const out = await mkdtemp(path.join(tmpdir(), "eylo-gateway-browser-"));
const env = {
  ...process.env,
  EYLO_GITHUB_PAGES: "false",
  VITE_SUPABASE_URL: "https://eylo-gateway-fixture.supabase.co",
  VITE_SUPABASE_ANON_KEY: "gateway-browser-public-fixture",
};
let browser, server;
try {
  const build = spawn(
    process.execPath,
    [
      viteCli,
      "build",
      "--outDir",
      out,
      "--emptyOutDir",
    ],
    { env, stdio: "pipe" },
  );
  let output = "";
  build.stdout.on("data", (chunk) => (output += chunk));
  build.stderr.on("data", (chunk) => (output += chunk));
  assert.equal((await once(build, "exit"))[0], 0, output.slice(-3000));
  server = spawn(
    process.execPath,
    [
      viteCli,
      "preview",
      "--outDir",
      out,
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    { env, stdio: "ignore" },
  );
  let ready = false;
  for (let i = 0; i < 80; i += 1) {
    try {
      if ((await fetch(origin)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, "production root preview starts");
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [],
    direct = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://fonts.googleapis.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.route(
    /https:\/\/(api\.openalex\.org|export\.arxiv\.org|www\.ebi\.ac\.uk|api\.crossref\.org|api\.semanticscholar\.org)\//,
    (route) => {
      direct.push(route.request().url());
      return route.abort();
    },
  );
  const calls = [];
  let holdRetry;
  let phase = "unavailable";
  await page.route("**/api/discovery?**", async (route) => {
    const provider = new URL(route.request().url()).searchParams.get(
      "provider",
    );
    calls.push(provider);
    if (holdRetry) await holdRetry.promise;
    if (phase === "partial" && provider === "openalex_authors")
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ results: [{
          id: "https://openalex.org/A5033953099",
          display_name: "Alex Example",
          last_known_institutions: [{ display_name: "Sample University", country_code: "GB" }],
          works_count: 3,
        }] }),
      });
    if (phase === "partial" && provider === "openalex_works")
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              id: "https://openalex.org/W999999999999",
              title: "Fixture: Sleep and learning",
              publication_year: 2025,
              cited_by_count: 0,
              type: "conference-abstract",
              authorships: [{ author: {
                id: "https://openalex.org/A5033953099",
                display_name: "Fixture Researcher",
              } }],
              abstract_inverted_index: { Sleep: [0], learning: [1] },
            },
          ],
        }),
      });
    return route.fulfill({
      status: phase === "limited" ? 429 : 503,
      contentType: "application/json",
      body: JSON.stringify({
        code: phase === "limited"
          ? "DISCOVERY_RATE_LIMITED"
          : phase === "coordination"
            ? "PROVIDER_COORDINATION_UNAVAILABLE"
            : "DISCOVERY_RATE_LIMIT_UNAVAILABLE",
        error: "Private upstream information must not be displayed",
      }),
    });
  });
  await page.goto(origin + "/discover?q=sleep%20learning");
  await page
    .getByText(/EYLO’s research connection is temporarily unavailable/)
    .waitFor();
  assert.equal(
    await page
      .getByText(/The scholarly paper indexes are temporarily unavailable/)
      .count(),
    0,
  );
  assert.equal(await page.getByText(/Private upstream information/).count(), 0);
  // The guest handoff must be visible and keyboard reachable at phone widths.
  const mobileHandoff = page.getByRole("link", { name: "Save research", exact: true });
  assert.equal(await page.getByRole("button", { name: "Save to Library", exact: true }).count(), 0, "guest research never offers private persistence");
  await mobileHandoff.waitFor({ state: "visible" });
  const signupHref = await mobileHandoff.getAttribute("href");
  const signupUrl = new URL(signupHref, origin);
  const projectUrl = new URL(signupUrl.searchParams.get("from"), origin);
  assert.equal(signupUrl.pathname, "/register");
  assert.equal(projectUrl.pathname, "/projects");
  assert.equal(projectUrl.searchParams.get("new"), "1");
  assert.equal(projectUrl.searchParams.get("idea"), "sleep learning");
  await mobileHandoff.focus();
  assert.equal(await mobileHandoff.evaluate(element => element === document.activeElement), true);
  phase = "coordination";
  await page.reload();
  await page
    .getByText(/EYLO’s research connection is temporarily unavailable/)
    .waitFor();
  assert.equal(
    await page.getByText(/The scholarly paper indexes are temporarily unavailable/).count(),
    0,
    "a shared provider-coordination outage must be attributed to EYLO's connection, not to the source indexes",
  );
  assert.equal(await page.getByText(/Private upstream information/).count(), 0);
  // A direct ?q= link still searches immediately, but visitors can now
  // change level, goal and recency without leaving the result page.
  const refine = page.getByRole("button", { name: "Refine research scope" });
  await refine.click();
  assert.equal(await page.getByRole("button", { name: "Close research scope" }).getAttribute("aria-expanded"), "true");
  await page.getByRole("heading", { name: "Set the scope." }).waitFor();
  await page.getByRole("button", { name: "University student" }).click();
  await page.getByRole("button", { name: "Literature review" }).click();
  await page.getByRole("button", { name: "Balanced", exact: true }).click();
  await page.getByRole("button", { name: "Close research scope" }).click();
  assert.equal(await page.getByRole("heading", { name: "Set the scope." }).count(), 0);
  if (process.env.EYLO_E2E_ARTIFACT_DIR) {
    await mkdir(process.env.EYLO_E2E_ARTIFACT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(
        process.env.EYLO_E2E_ARTIFACT_DIR,
        "discovery-gateway-mobile.png",
      ),
      fullPage: true,
    });
  }
  phase = "partial";
  await page.reload();
  await page
    .getByRole("heading", { name: "Fixture: Sleep and learning", exact: true })
    .waitFor();
  await page.getByText("Conference abstract only", { exact: true }).waitFor();
  await page.getByText('Few sources answered, so papers may be missing.').waitFor();
  calls.length = 0;
  const retry = page.getByRole("button", { name: "Retry missing sources", exact: true });
  holdRetry = Promise.withResolvers();
  await retry.click();
  await page.getByRole("button", { name: "Retrying missing sources…" }).waitFor();
  await page.getByRole("heading", { name: "Fixture: Sleep and learning", exact: true }).waitFor();
  holdRetry.resolve();
  holdRetry = null;
  await retry.waitFor();
  assert.deepEqual(calls.sort(), ["arxiv", "crossref", "europe_pmc", "openalex_institutions", "semantic_scholar"]);
  assert.equal(await page.getByRole("heading", { name: "Fixture: Sleep and learning", exact: true }).count(), 1);
  // Researcher outreach must never retain the old draft/recipient when the
  // user searches for a different researcher or topic.
  await page.goto(origin + "/find-researchers?q=Alex%20Example");
  await page.getByRole("button", { name: /Prepare inquiry/ }).first().click();
  await page.getByRole("heading", { name: "Contact Alex Example" }).waitFor();
  await page.getByRole("textbox", { name: /Verified institutional email/ }).fill("alex@example.edu");
  await page.getByRole("search").getByRole("textbox").fill("climate adaptation");
  await page.getByRole("search").getByRole("button", { name: "Search" }).click();
  await page.getByRole("heading", { name: "Contact Alex Example" }).waitFor({ state: "detached" });
  assert.equal(await page.getByRole("heading", { name: "Contact Alex Example" }).count(), 0);
  assert.equal(await page.getByRole("textbox", { name: /Verified institutional email/ }).count(), 0);
  phase = "limited";
  await page.goto(origin + "/discover?q=sleep%20learning");
  await page
    .getByText(/EYLO’s search request limit has been reached/)
    .waitFor();
  // An unreachable researcher provider is not scientific evidence that no
  // researchers matched the user's query. Both search paths must report failure.
  phase = "unavailable";
  await page.goto(origin + "/find-researchers?q=Alex%20Example");
  await page.getByRole("alert").getByText(
    /Researcher indexes are unavailable right now/,
  ).waitFor();
  assert.equal(
    await page.getByText(/No public profiles matched this query/).count(),
    0,
  );
  // Explicit signed-in Library handoff against the real browser bundle and
  // isolated HTTP fixtures. No hosted account, database or AI provider is used.
  const sb = "https://eylo-gateway-fixture.supabase.co";
  const owner = { id: "00000000-0000-4000-8000-000000000001", email: "researcher@example.org", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {} };
  const savedId = "20000000-0000-4000-8000-000000000001";
  const projectId = "10000000-0000-4000-8000-000000000001";
  const stamp = "2026-12-16T00:00:00Z";
  const fixtureRow = (id, data) => ({ id, user_id: owner.id, data, created_date: stamp, updated_date: stamp });
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,OPTIONS" };
  const reply = (route, value, status = 200) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(value) });
  let savedRow = null, writes = 0, reads = 0, failSave = true;
  await page.route("**/api/capabilities", route => reply(route, { ai: false, billing: false }));
  await page.route(sb + "/**", async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.endsWith("/token")) return reply(route, { user: owner, access_token: "research-fixture-access", refresh_token: "research-fixture-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now()/1000) + 3600 });
    if (url.pathname.endsWith("/user")) return reply(route, owner);
    const table = url.pathname.split("/").at(-1);
    if (table !== "saved_papers" && table !== "projects") return reply(route, []);
    if (request.method() === "POST" && table === "saved_papers") {
      const payload = request.postDataJSON();
      assert.equal(payload.user_id, owner.id);
      assert.equal(payload.data.title, "Fixture: Sleep and learning");
      writes++;
      if (failSave) return reply(route, { message: "Synthetic persistence outage" }, 503);
      savedRow = fixtureRow(savedId, payload.data);
      return reply(route, savedRow, 201);
    }
    assert.equal(url.searchParams.get("user_id"), "eq." + owner.id);
    if (request.method() === "PATCH" && table === "saved_papers") {
      assert.equal(url.searchParams.get("id"), "eq." + savedId);
      savedRow = { ...savedRow, ...request.postDataJSON() };
      return reply(route, savedRow);
    }
    assert.equal(request.method(), "GET");
    if (table === "saved_papers") reads++;
    const filter = url.searchParams.get("data");
    const expected = filter?.startsWith("cs.") ? JSON.parse(filter.slice(3)) : null;
    const rows = (table === "saved_papers" ? (savedRow ? [savedRow] : []) : [fixtureRow(projectId, { title: "Fixture research project" })])
      .filter(row => (!url.searchParams.get("id") || url.searchParams.get("id") === "eq." + row.id) && (!expected || Object.entries(expected).every(([key, value]) => row.data[key] === value)));
    const single = request.headers().accept?.includes("application/vnd.pgrst.object+json");
    return single && !rows.length ? reply(route, { code: "PGRST116", message: "No row" }, 406) : reply(route, single ? rows[0] : rows);
  });
  await page.goto(origin + "/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill("Synthetic-fixture-password");
  await page.getByRole("button", { name: "Continue with password" }).click();
  await page.waitForURL(url => !url.pathname.includes("/login"));
  phase = "partial";
  await page.goto(origin + "/search?q=sleep%20learning");
  const save = page.getByRole("button", { name: "Save to Library", exact: true });
  await save.waitFor();
  const priorReads = reads;
  assert.equal(writes, 0, "Viewing results must never write private evidence");
  assert.equal(await page.getByRole("link", { name: "Back to workspace" }).getAttribute("href"), "/home");
  const mobileProject = page.locator('#papers > div[class~="sm:hidden"]').getByRole("link", { name: "Create research project", exact: true });
  await mobileProject.waitFor({ state: "visible" });
  assert.equal(await mobileProject.count(), 1, "Exactly one mobile project handoff is accessible");
  assert.equal(await mobileProject.getAttribute("href"), "/projects?new=1&idea=sleep+learning");
  await save.click();
  await page.getByRole("alert").getByText(/Library save could not be confirmed/).waitFor();
  assert.equal(await page.getByRole("link", { name: "Open saved paper" }).count(), 0);
  assert.ok(reads > priorReads);
  failSave = false;
  await page.getByRole("button", { name: "Retry Library save" }).click();
  const openSaved = page.getByRole("link", { name: "Open saved paper", exact: true });
  await openSaved.waitFor();
  assert.equal(await openSaved.getAttribute("href"), "/library?focus=" + savedId);
  assert.equal(writes, 2);
  await page.reload();
  await save.click();
  await openSaved.waitFor();
  assert.equal(writes, 2, "Canonical saver reuses existing scholarly identity");
  await openSaved.click();
  await page.getByRole("heading", { name: "Fixture: Sleep and learning", exact: true }).waitFor();
  await page.getByRole("button", { name: "Ask this paper", exact: true }).waitFor();
  await page.getByRole("combobox", { name: "Link paper to a project" }).selectOption(projectId);
  await page.getByRole("link", { name: "Open project", exact: true }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Open project", exact: true }).getAttribute("href"), "/projects/" + projectId);
  assert.equal(savedRow.data.project_id, projectId);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true);
    assert.deepEqual(
    direct,
    [],
    "hosted failures never bypass the gateway to reach providers",
  );
  assert.deepEqual(errors, [], "gateway error states do not crash discovery");
  console.log(
    "PASS: actual root production bundle on mobile390 distinguishes EYLO gateway503, partial source results and shared429; raw errors stay private; no direct-provider fallback. HTTP transport is synthetic, not hosted/provider acceptance.",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
