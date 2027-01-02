import { viteCli } from './fixtures/vite-cli.mjs';
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { WORKBENCH_TOOLS } from "../src/lib/product-workbench.mjs";
import { WORKSPACE_EXPORT_TABLES } from "../src/lib/workspace-export.mjs";
import { PRODUCT_TOOLS } from "../src/lib/product-registry.mjs";
import { createSupervisionSnapshotRpcFixture } from "./fixtures/supervision-snapshot-rpc.mjs";
const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const out = await mkdtemp(path.join(tmpdir(), "eylo-products-build-"));
const host = `http://127.0.0.1:${port}`,
  sb = "https://eylo-products-fixture.supabase.co";
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "products@example.org",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: {},
};
const ownerB = "00000000-0000-4000-8000-000000000002";
const ownerC = "00000000-0000-4000-8000-000000000003";
const now = () => new Date().toISOString();
const tables = {
  projects: [
    {
      id: "10000000-0000-4000-8000-000000000001",
      user_id: user.id,
      data: { title: "Product fixture project", plan_items: [] },
      updated_date: now(),
    },
  ],
  notes: [
    {
      id: "20000000-0000-4000-8000-000000000001",
      user_id: user.id,
      data: {
        title: "Canonical fixture note",
        content: "Private offline memory canary supplied by user.",
        tags: [],
      },
      updated_date: now(),
    },
  ],
  profiles: [],
  notifications: [],
  time_entries: [],
  eyra_messages: [
    {
      id: randomUUID(),
      user_id: user.id,
      conversation_id: randomUUID(),
      content: "Saved EYRA source fixture",
      created_date: now(),
    },
  ],
  eylo_directory: [
    {
      user_id: ownerB,
      display_name: "Consenting fixture member",
      visible: true,
      about: "",
      created_date: now(),
      updated_date: now(),
    },
  ],
  eylo_teams: [],
  eylo_team_invites: [],
  eylo_team_members: [],
  eylo_connections: [],
  eylo_community_posts: [],
  eylo_peer_submissions: [],
  eylo_peer_reviews: [],
  eylo_feedback: [],
  eylo_api_tokens: [],
};
for (const table of WORKSPACE_EXPORT_TABLES) tables[table] ??= [];
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
};
const json = (route, value, status = 200) =>
  route.fulfill({
    status,
    headers,
    contentType: "application/json",
    body: JSON.stringify(value),
  });
let rpcResults = {},
  aiCalls = 0,
  recoveryCalls = 0;
const supervisionTokens = new Map([
  ["product-fixture-access-token", user.id],
  ["reviewer-fixture-access-token", ownerB],
  ["outsider-fixture-access-token", ownerC],
]);
const submitSupervisionSnapshot = createSupervisionSnapshotRpcFixture({
  submissions: tables.eylo_peer_submissions,
  connections: tables.eylo_connections,
  tokens: supervisionTokens,
  makeId: randomUUID,
  now,
});
const supervisionRpcCalls = [];
let loseNextSupervisionResponse = false;
let browser, server, page;
async function capture(name) {
  if (!process.env.EYLO_E2E_ARTIFACT_DIR) return;
  await mkdir(process.env.EYLO_E2E_ARTIFACT_DIR, { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: path.join(process.env.EYLO_E2E_ARTIFACT_DIR, name + ".png"),
    fullPage: true,
  });
}
const build = spawn(
  process.execPath,
  [viteCli, "build", "--outDir", out],
  {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: sb,
      VITE_SUPABASE_ANON_KEY: "products-public-fixture",
    },
    stdio: ["ignore", "ignore", "pipe"],
  },
);
let buildErrors = "";
build.stderr.on("data", (chunk) => {
  buildErrors += chunk;
});
const [exit] = await once(build, "exit");
if (exit !== 0)
  throw new Error(
    "Fixture production build failed: " + buildErrors.slice(-2000),
  );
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
  { stdio: "ignore" },
);
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(host)).ok) break;
    } catch {}
    if (i === 99) throw new Error("Preview server did not start");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  const context = await browser.newContext({
    timezoneId: "America/Los_Angeles",
    viewport: { width: 390, height: 844 },
  });
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    console.log("FIXTURE PAGE ERROR:", error instanceof Error ? "exception" : "unknown failure"),
  );
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(host + "/assets/"))
      console.log(
        "OFFLINE ASSET FAILURE:",
        req.url().slice(host.length),
        req.failure()?.errorText,
      );
  });
  await context.route("**/api/capabilities", (route) => {
    recoveryCalls++;
    return json(route, {
      ai: true,
      billing: false,
      contact: false,
      institution_analytics: false,
      scheduled_monitoring: false,
    });
  });
  await context.route("**/api/deployment-status", (route) =>
    json(route, { deployment_sha: "fixture", provenance_verified: false }),
  );
  await context.route("**/api/admin-operations", (route) =>
    json(route, { error: "Administrator permission required." }, 403),
  );
  let deletionBegins = 0, deletionResumes = 0;
  const deletionReceipt = "eylo_delete_d0000000-0000-4000-8000-000000000010_" + "f".repeat(64);
  await context.route("**/api/account-deletion", route => {
    const request=route.request();
    if(request.method()==="GET")return json(route,{available:true,scope:"fixture-only"});
    const body=request.postDataJSON();
    if(body.action==="begin") {
      assert.equal(body.password,"Fixture-deletion-password");assert.equal(body.confirmation,"DELETE MY EYLO ACCOUNT");
      assert.ok(request.headers().authorization.startsWith("Bearer "));
      deletionBegins++;return json(route,{id:"d0000000-0000-4000-8000-000000000010",phase:"queued",receipt_token:deletionReceipt},202);
    }
    assert.equal(body.action,"resume");assert.equal(body.receipt_token,deletionReceipt);deletionResumes++;
    if(deletionResumes===1)return json(route,{error:"fixture_interruption"},503);
    return json(route,{phase:deletionResumes===2?"storage":"complete"},deletionResumes===2?202:200);
  });
  await context.route("**/api/eyra", (route) => {
    aiCalls++;
    return route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: 'event: delta\ndata: {"type":"delta","delta":"Δοκιμαστική μετάφραση"}\n\nevent: done\ndata: {"type":"done","text":"Δοκιμαστική μετάφραση"}\n\n',
    });
  });
  await context.route(`${sb}/**`, async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (url.pathname.includes("/auth/v1/token"))
      return json(route, {
        access_token: "product-fixture-access-token",
        refresh_token: "product-fixture-refresh",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user,
      });
    if (url.pathname.includes("/auth/v1/logout")) return json(route, {});
    if (url.pathname.includes("/auth/v1/user")) return json(route, user);
    if (url.pathname.includes("/rpc/")) {
      const rpc = url.pathname.split("/").at(-1),
        body = req.postDataJSON();
      if (rpc === "run_project_task_workflow") {
        if (!rpcResults[body.p_run_id])
          rpcResults[body.p_run_id] = {
            id: body.p_run_id,
            task_ids: [randomUUID(), randomUUID()],
          };
        return json(route, rpcResults[body.p_run_id]);
      }
      if (rpc === "materialize_workbench_record")
        return json(route, { id: body.p_result_id, tool: body.p_tool });
      if (rpc === "save_authored_tool_note") {
        if (!tables.notes.some((n) => n.id === body.p_id))
          tables.notes.push({
            id: body.p_id,
            user_id: user.id,
            data: {
              title: body.p_title,
              content: body.p_content,
              tags: ["translation"],
            },
            updated_date: now(),
          });
        return json(route, body.p_id);
      }
      if (rpc === "submit_supervision_snapshot") {
        supervisionRpcCalls.push(body);
        const result = await submitSupervisionSnapshot({
          body,
          authorization: req.headers().authorization,
        });
        if (loseNextSupervisionResponse && result.status === 200) {
          loseNextSupervisionResponse = false;
          return json(route, {
            code: "fixture_response_lost_after_commit",
            message: "The response was lost after the server committed the snapshot.",
          }, 503);
        }
        return json(route, result.body, result.status);
      }
      throw new Error("Unknown fixture RPC " + rpc);
    }
    const table = url.pathname.split("/").at(-1);
    assert.ok(table in tables, "Unexpected fixture table " + table);
    const filters = [...url.searchParams].filter(
      ([, value]) => value.startsWith("eq.") || value === "is.null",
    );
    const matches = (row) =>
      filters.every(
        ([key, value]) =>
          String(
            key.startsWith("data->>") ? row.data?.[key.slice(7)] : row[key],
          ) === value.slice(3) ||
          (value === "is.null" && row[key] == null),
      );
    let rows = tables[table].filter(matches);
    if (req.method() === "POST") {
      const payload = req.postDataJSON();
      assert.equal(
        payload.user_id,
        user.id,
        "new rows use authenticated owner",
      );
      if (table === "eylo_api_tokens") {
        assert.match(payload.token_hash, /^[0-9a-f]{64}$/);
        assert.equal(JSON.stringify(payload).includes("eylo_pat_"), false);
      }
      const row = {
        id: randomUUID(),
        ...(table === "notes" ? {version: 1} : {}),
        created_date: now(),
        updated_date: now(),
        ...(table === "eylo_connections" || table === "eylo_team_invites"
          ? { status: "pending" }
          : {}),
        ...(table === "eylo_feedback" ? { status: "submitted" } : {}),
        ...payload,
      };
      tables[table].push(row);
      rows = [row];
    } else if (req.method() === "PATCH") {
      rows.forEach((row) =>
        Object.assign(row, req.postDataJSON(), { updated_date: now(), ...(table === "notes" ? {version: row.version + 1} : {}) }),
      );
    } else if (req.method() === "DELETE")
      tables[table] = tables[table].filter((row) => !matches(row));
    const single = req
      .headers()
      .accept?.includes("application/vnd.pgrst.object+json");
    if (single && !rows.length)
      return json(route, { code: "PGRST116", message: "No matching row" }, 406);
    return json(
      route,
      single
        ? rows[0]
        : rows.slice(
            Number(url.searchParams.get("offset")) || 0,
            (Number(url.searchParams.get("offset")) || 0) +
              (Number(url.searchParams.get("limit")) || rows.length),
          ),
    );
  });
  await page.goto(host + "/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password").fill("Fixture-password-123");
  await page.getByRole("button", { name: "Continue with password" }).click();
  // Wait for the actual authenticated navigation; click completion does not
  // wait for asynchronous Supabase sign-in/session persistence.
  await page.waitForURL(url => url.pathname !== "/login");
  // A URL change precedes loading the lazy authenticated layout. Leaving at
  // that point cancels its asset requests and masks bootstrap failures.
  await page.locator("main#main-content").waitFor({ state: "visible" });
  await page.getByRole("heading").first().waitFor();
  if (process.env.EYLO_DIRECTORY_ROUTES === "1") {
    const { verifyDirectoryRoutes, verifyResearchRecords } = await import("./fixtures/directory-routes.mjs");
    await verifyResearchRecords(page, host, tables.projects[0].id);
    await verifyDirectoryRoutes(page, host, tables.projects[0].id);
  }
  await page.goto(host + "/tools");
  // Regression: outside-click handling must not dismiss the mobile directory
  // while a keyboard or touch user focuses and types into its search.
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  const mobileMenu = page.locator("#mobile-navigation-panel");
  for (const name of ["Home", "Search", "Projects", "Library", "Learn", "Notes", "All tools", "Settings"]) {
    await mobileMenu.getByRole("link", { name, exact: true }).waitFor();
  }
  await mobileMenu.getByRole("link", { name: "All tools", exact: true }).focus();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open navigation menu" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Open navigation menu" })
    .evaluate(button => document.activeElement === button), true, "Escape restores mobile menu focus");
  // The authenticated directory uses an outcome-first heading; match the
  // current accessible UI contract instead of a removed historical title.
  await page
    .getByRole("heading", { name: "What would you like to do?", exact: true })
    .waitFor();
  await page.getByRole("region", { name: "Browse EYLO tools" }).waitFor();
  const directoryInput = page.getByRole("searchbox", { name: "Find a tool or task" });
  await directoryInput.fill("unmatchedfixturetermxyz");
  await page.getByRole("heading", { name: "No tools found" }).waitFor();
  await page.getByRole("button", { name: "Show all tools", exact: true }).press("Enter");
  assert.equal(await directoryInput.inputValue(), "");
  assert.ok(await directoryInput.evaluate(input => document.activeElement === input));
  // Category pills intentionally scroll inside their own container on mobile.
  // This must not create document-level horizontal overflow.
  assert.equal(await page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth + 1
    && document.body.scrollWidth <= window.innerWidth + 1), true,
    "Tools directory must not overflow the mobile viewport");
  for (const product of PRODUCT_TOOLS)
    assert.equal(
      await page
        .locator(".eylo-page")
        .last()
        .getByRole("link", {
          name: new RegExp(
            "^" + product.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          ),
        })
        .count(),
      1,
      product.title + " discoverable",
    );
  const researchJourneyCard = page.locator(".eylo-tool-card").filter({ hasText: "Research journey" }).first();
  await researchJourneyCard.getByRole("button", { name: "Add Research journey to favorites" }).click();
  await page.getByRole("heading", { name: "Favorites", exact: true }).waitFor();
  await researchJourneyCard.getByRole("button", { name: "Remove Research journey from favorites" }).waitFor();
  await researchJourneyCard.getByRole("link", { name: /Research journey:/ }).click();
  await page.waitForURL(url => url.pathname === "/research-journey");
  await page.goto(host + "/tools");
  await page.getByRole("heading", { name: "Recently opened", exact: true }).waitFor();
  await page.getByRole("heading", { name: "More in Research", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Favorites", exact: true }).waitFor();
  await capture("tools-hub-mobile");
  await page.setViewportSize({ width: 1280, height: 900 });
  await capture("tools-hub-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  console.log(
    "PASS fixture: all22 product entries are discoverable in the authenticated tools hub.",
  );
  if (!process.env.EYLO_COLLAB_ONLY) {
    const values = {
      spaces: {},
      skills: {
        baseline: "1",
        current: "3",
        target: "4",
        practice: "Supplied practice sessions",
      },
      interview: {
        role: "Researcher",
        question: "Explain evidence",
        answer: "My recorded response",
        seconds: "25",
      },
      workflows: { steps: "Review sources\nWrite methods" },
      studio: {
        audience: "Research team",
        purpose: "Explain design",
        content: "User-authored studio text.",
      },
      methodology: {
        question: "What changed?",
        approach: "Describe supplied observations",
        limitations: "Small sample",
      },
      ethics: { retention: "Delete identifiers after the consented period" },
      conferences: {
        website: "https://example.org/conference-fixture",
        date: "2026-12-05",
        deadline: "2026-12-01",
        location: "Online",
        fee: "0.00",
      },
      forms: {
        definition: "Name | text | required\nCount | number | optional",
      },
    };
    for (const [tool, config] of Object.entries(WORKBENCH_TOOLS)) {
      await page.goto(
        `${host}/projects/${tables.projects[0].id}/workbench/${tool}`,
      );
      await page
        .getByRole("heading", { name: config.title, exact: true })
        .waitFor();
      await page
        .getByRole("button", {
          name: `New ${config.title} record`,
          exact: true,
        })
        .click();
      await page
        .getByLabel("Record title", { exact: true })
        .fill(`${config.title} authored fixture`);
      for (const [key, label, type] of config.fields) {
        if (type === "projects") {
          await page
            .getByRole("checkbox", {
              name: "Product fixture project",
              exact: true,
            })
            .check();
          continue;
        }
        if (values[tool][key] !== undefined)
          await page.getByLabel(label, { exact: true }).fill(values[tool][key]);
      }
      if (tool === "workflows") {
        await page.getByLabel("Run automatically", { exact: true }).selectOption("weekly");
        await page.getByLabel("First run on", { exact: true }).fill("2099-01-05");
        await capture("workflow-schedule");
      }
      await page
        .getByRole("button", { name: "Apply record to draft", exact: true })
        .click();
      await page
        .getByRole("button", { name: `Save ${config.title}`, exact: true })
        .click();
      await page.getByText(`${config.title} saved.`, { exact: true }).waitFor();
      await page.reload();
      await page
        .getByRole("heading", {
          name: `${config.title} authored fixture`,
          exact: true,
        })
        .waitFor();
      assert.equal(
        tables.projects[0].data.product_workbench[tool].records.length,
        1,
      );
      if (["workflows", "studio", "conferences"].includes(tool)) {
        page.once("dialog", (dialog) => dialog.accept());
        await page
          .getByRole("button", {
            name:
              tool === "workflows"
                ? "Previewed tasks: confirm creation"
                : tool === "studio"
                  ? "Create Note from saved draft"
                  : "Add saved deadline to Calendar",
            exact: true,
          })
          .click();
        await page
          .getByText(
            "Records created in your workspace. Reload before another modification.",
            { exact: true },
          )
          .waitFor();
      }
      if (tool === "workflows") {
        assert.equal(tables.projects[0].data.product_workbench.workflows.records[0].schedule, "weekly");
        await page.goto(`${host}/automations`);
        await page.getByText("Runs automatically weekly from 2099-01-05", { exact: false }).waitFor();
        await page.getByText("Next run 2099-01-05", { exact: false }).waitFor();
        await capture("automations");
      }
      if (tool === "forms") {
        await page.getByRole("button", { name: "Fill private form" }).click();
        await page
          .getByLabel("Name *", { exact: true })
          .fill("Private form response");
        await page.getByLabel("Count", { exact: true }).fill("2");
        await page
          .getByRole("button", { name: "Apply private response to draft" })
          .click();
        await page
          .getByRole("button", { name: "Save Smart Forms", exact: true })
          .click();
        await page.getByText("Smart Forms saved.", { exact: true }).waitFor();
        assert.equal(
          tables.projects[0].data.product_workbench.forms.records[0].responses
            .length,
          1,
        );
        const csvEvent = page.waitForEvent("download");
        await page.getByRole("button", {name:"Export saved responses CSV"}).click();
        const csvDownload = await csvEvent, csvStream = await csvDownload.createReadStream();
        let csvText = ""; for await (const chunk of csvStream) csvText += chunk;
        assert.ok(csvDownload.suggestedFilename().endsWith("-responses.csv"));
        assert.ok(csvText.includes('"Private form response","2"'));

      }
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        config.title + " mobile overflow",
      );
      // The status badge must not squeeze the title into a broken column.
      if (page.viewportSize().width < 640)
        assert.ok((await page.locator("h1").first().boundingBox()).width > 240, config.title + " title width");
      console.log(
        `PASS fixture: ${config.title} authoring, explicit save/reload and product-specific preview/action.`,
      );
    }
    await page.goto(`${host}/projects/${tables.projects[0].id}/spreadsheet`);
    await page.getByLabel("Cell A1", { exact: true }).fill("2");
    await page.getByLabel("Cell A2", { exact: true }).fill("3");
    await page.getByLabel("Cell B1", { exact: true }).fill("=SUM(A1:A2)");
    assert.equal(await page.getByRole("button", { name: "Export saved values CSV", exact: true }).isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "Export editable XLSX", exact: true }).isDisabled(), true);
    await page
      .getByRole("button", { name: "Save Spreadsheets", exact: true })
      .click();
    await page.getByText("Spreadsheets saved.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Export saved values CSV", exact: true }).isEnabled(), true);
    assert.equal(await page.getByRole("button", { name: "Export editable XLSX", exact: true }).isEnabled(), true);
    await page.reload();
    assert.equal(
      await page.getByLabel("Cell B1", { exact: true }).inputValue(),
      "=SUM(A1:A2)",
    );
    await page.getByRole("button", { name: "Show evaluated cell values", exact: true }).click();
    await page.getByRole("cell", { name: "5", exact: true }).waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Spreadsheet root overflow",
    );
    await capture("spreadsheet-mobile");
    console.log(
      "PASS fixture: Spreadsheet real cell editing, saved formula, reload and evaluated aggregate.",
    );
    await page.goto(host + "/notes");
    await page.getByRole("heading", { name: "Notes", exact: true }).waitFor();
    await page.getByLabel("Note title", { exact: true }).fill("First save fixture note");
    await page.getByLabel("Note content", { exact: true }).fill("First revision");
    await page.getByPlaceholder("methods, grant, reading").fill("portable-fixture");
    await page.getByRole("button", { name: "Save note", exact: true }).click();
    await page.getByRole("heading", { name: "Version history", exact: true }).waitFor();
    const firstSavedNote = tables.notes.find(row => row.data?.title === "First save fixture note");
    assert.ok(firstSavedNote, "first save created a canonical note");
    const firstSavedId = firstSavedNote.id;
    await page.getByLabel("Note content", { exact: true }).fill("Second revision");
    await page.getByRole("button", { name: "Save note", exact: true }).click();
    await page.waitForFunction(() => document.body.innerText.includes("Version history updates when note content changes."));
    assert.equal(tables.notes.filter(row => row.data?.title === "First save fixture note").length, 1);
    assert.equal(tables.notes.find(row => row.id === firstSavedId).data.content, "Second revision");
    await page.reload();
    await page.getByRole("button", { name: /First save fixture note/ }).click();
    assert.equal(await page.getByLabel("Note content", { exact: true }).inputValue(), "Second revision");
    console.log("PASS fixture: Notes first-save receipt adopts the saved record, next edit updates that record, and reload restores its content.");
    // Export only the saved note selected by the visible tag filter.
    await page.getByRole("button",{name:"portable-fixture",exact:true}).click();
    const notesExportButton=page.getByRole("button",{name:"Export visible saved notes (.json)",exact:true});
    await notesExportButton.waitFor();
    assert.equal(await notesExportButton.isEnabled(),true);
    page.once("dialog",dialog=>dialog.dismiss());
    await notesExportButton.click();
    assert.equal(await page.getByText("Local download requested. No notes changed.",{exact:true}).count(),0);
    const notesDownloadEvent=page.waitForEvent("download");
    page.once("dialog",dialog=>dialog.accept());
    await notesExportButton.click();
    const notesDownload=await notesDownloadEvent;
    assert.equal(notesDownload.suggestedFilename(),"eylo-notes-snapshot.json");
    const notesStream=await notesDownload.createReadStream();
    assert.ok(notesStream);
    const noteChunks=[];
    for await(const chunk of notesStream)noteChunks.push(chunk);
    const portableNotes=JSON.parse(Buffer.concat(noteChunks).toString("utf8"));
    assert.equal(portableNotes.format,"eylo-notes-snapshot-v1");
    assert.equal(portableNotes.count,1);
    assert.deepEqual(portableNotes.notes,[{title:"First save fixture note",content:"Second revision",tags:["portable-fixture"],version:tables.notes.find(row=>row.id===firstSavedId).version,updatedAt:new Date(tables.notes.find(row=>row.id===firstSavedId).updated_date).toISOString()}]);
    assert.ok(!JSON.stringify(portableNotes).includes(user.id));
    assert.ok(!JSON.stringify(portableNotes).includes(firstSavedId));
    assert.ok(!JSON.stringify(portableNotes).includes("Private offline memory canary supplied by user."));
    assert.equal(tables.notes.find(row=>row.id===firstSavedId).data.content,"Second revision");
    console.log("PASS fixture: Notes confirms local export, respects a visible tag filter and downloads exact saved content without other note or account IDs.");

    await page.goto(host + "/tools/memory");
    await page.getByRole("button", { name: "Load my saved sources" }).click();
    await page
      .getByText("Loaded up to 1,000 recent records per source.", {
        exact: true,
      })
      .waitFor();
    await page.getByLabel("Search remembered content").fill("offline memory");
    await page
      .getByRole("heading", { name: "Canonical fixture note", exact: true })
      .waitFor();
    assert.equal(aiCalls, 0);
    console.log(
      "PASS fixture: Memory retrieves canonical source text and attribution without a model or memory table.",
    );
    await page.getByRole("button", { name: "Clear loaded sources", exact: true }).click();
    assert.equal(await page.getByLabel("Search remembered content").inputValue(), "");
    assert.equal(await page.getByRole("heading", { name: "Canonical fixture note", exact: true }).count(), 0);
    await page.getByLabel("Search remembered content").fill("offline memory");
    assert.equal(await page.getByRole("heading", { name: "Canonical fixture note", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Load my saved sources" }).click();
    await page.getByText("Loaded up to 1,000 recent records per source.", { exact: true }).waitFor();
    await page.getByLabel("Search remembered content").fill("offline memory");
    await page.getByRole("heading", { name: "Canonical fixture note", exact: true }).waitFor();
    assert.equal(aiCalls, 0);
    console.log("PASS fixture: Memory clears private loaded sources and requires a fresh explicit load.");
    // Real Chromium navigation across >100 owner-scoped loaded matches.
    const extraMemoryRows = Array.from({ length: 137 }, (_, i) => ({
      id: randomUUID(), user_id: user.id, conversation_id: randomUUID(),
      content: { text: "Pagination fixture phrase " + i, metadata: "Unindexed private fixture metadata" }, created_date: now(),
    }));
    tables.eyra_messages.push(...extraMemoryRows);
    try {
      await page.getByRole("button", { name: "Load my saved sources", exact: true }).click();
      await page.getByText("Loaded up to 1,000 recent records per source.", { exact: true }).waitFor();
      await page.getByLabel("Search remembered content").fill("Pagination fixture phrase");
      await page.getByText("137 matches in loaded sources · Page 1 of 6", { exact: true }).waitFor();
      const nav = page.getByRole("navigation", { name: "Memory result pages" });
      assert.equal(await nav.getByRole("button", { name: "Previous", exact: true }).isDisabled(), true);
      for (let n = 2; n <= 6; n++) {
        await nav.getByRole("button", { name: "Next", exact: true }).click();
        await page.getByText("137 matches in loaded sources · Page " + n + " of 6", { exact: true }).waitFor();
      }
      assert.equal(await nav.getByRole("button", { name: "Next", exact: true }).isDisabled(), true);
      await page.getByText("Pagination fixture phrase 136", { exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Open EYRA workspace" }).last().getAttribute("href"), "/home?eyra=open");
      await page.getByLabel("Search remembered content").fill("Unindexed private fixture metadata");
      await page.getByText("No matching loaded sources.", { exact: true }).waitFor();
      await page.getByLabel("Search remembered content").fill("offline memory");
      await page.getByText("1 matches in loaded sources · Page 1 of 1", { exact: true }).waitFor();
      assert.equal(await nav.count(), 0);
      assert.equal(aiCalls, 0);
    } finally {
      const fixtureIds = new Set(extraMemoryRows.map(row => row.id));
      tables.eyra_messages = tables.eyra_messages.filter(row => !fixtureIds.has(row.id));
    }
    await page.getByRole("button", { name: "Clear loaded sources", exact: true }).click();
    console.log("PASS fixture: Memory reaches results beyond the previous first-100 cap and resets pagination on query change.");
    await page.goto(host + "/tools/translate");
    await page.getByLabel("Text to translate").fill("Supplied source text");
    await page
      .getByRole("button", { name: "Translate with EYRA", exact: true })
      .click();
    await page
      .getByRole("region", { name: "Translation output" })
      .filter({ hasText: "Δοκιμαστική μετάφραση" })
      .waitFor();
    await page
      .getByRole("button", { name: "Save reviewed translation to Notes" })
      .waitFor({ state: "visible" });
    page.once("dialog", (d) => d.accept());
    await page
      .getByRole("button", { name: "Save reviewed translation to Notes" })
      .click();
    await page
      .getByText("Reviewed translation saved to Notes.", { exact: true })
      .waitFor();
    assert.equal(
      tables.notes.filter((n) => n.data.title === "Translation to Greek")
        .length,
      1,
    );
    console.log(
      "PASS fixture: authenticated EYRA translation stream fixture and explicit canonical Note save. No real provider request.",
    );
    await page.getByLabel("Text to translate").fill("Supplied source with citation [1]");
    await page.getByRole("button", {name:"Translate with EYRA",exact:true}).click();
    await page.getByRole("alert").filter({hasText:"Translation reference check failed"}).waitFor();
    assert.equal(await page.getByRole("button", {name:"Save reviewed translation to Notes"}).isDisabled(),true);
    assert.equal(tables.notes.filter(n=>n.data.title === "Translation to Greek").length,1);
    console.log("PASS fixture: a translation that drops a supplied citation fails closed before canonical Note saving.");
    const viewerMonth = await page.evaluate(() => `${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,"0")}`);
    const firstDate = viewerMonth + "-01";
    const endDate = viewerMonth + "-02";
    const deadline = {id:randomUUID(),user_id:user.id,updated_date:now(),data:{title:"Floating conference deadline",description:"Supplied official deadline",all_day:true,start_at:firstDate+"T00:00:00.000Z",end_at:endDate+"T00:00:00.000Z",reminder_at:null,recurrence:"none",project_id:null}};
    tables.calendar_events.push(deadline);
    await page.goto(host+"/calendar?focus="+deadline.id);
    await page.waitForFunction(expected => document.querySelector('input[type="date"]')?.value === expected, firstDate);
    assert.equal(await page.getByLabel("All-day event",{exact:true}).isChecked(),true);
    assert.equal(await page.getByLabel("Starts",{exact:true}).inputValue(),firstDate);
    assert.equal(await page.getByRole("button",{name:"1, 1 events",exact:true}).count(),1);
    await page.getByLabel("Title",{exact:true}).fill("Reviewed floating deadline");
    await page.getByRole("button",{name:"Save event",exact:true}).click();
    await page.getByText("Event saved.",{exact:true}).waitFor();
    assert.equal(deadline.data.all_day,true);
    assert.equal(deadline.data.start_at,firstDate+"T00:00:00.000Z");
    assert.equal(deadline.data.end_at,endDate+"T00:00:00.000Z");
    // Download the saved occurrence, not an unsaved editor draft.
    await page.getByLabel("Title",{exact:true}).fill("Unsaved calendar draft canary");
    const calendarExportButton = page.getByRole("button",{name:"Export calendar (.ics)",exact:true});
    await calendarExportButton.waitFor();
    assert.equal(await calendarExportButton.isEnabled(),true);
    const calendarDownloadEvent = page.waitForEvent("download");
    page.once("dialog", dialog => dialog.accept());
    await calendarExportButton.click();
    const calendarDownload = await calendarDownloadEvent;
    assert.equal(calendarDownload.suggestedFilename(),"eylo-calendar.ics");
    const calendarStream = await calendarDownload.createReadStream();
    assert.ok(calendarStream);
    const calendarChunks = [];
    for await (const chunk of calendarStream) calendarChunks.push(chunk);
    const calendarText = Buffer.concat(calendarChunks).toString("utf8");
    assert.ok(calendarText.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
    assert.ok(calendarText.includes("DTSTART;VALUE=DATE:"+firstDate.replace(/-/g,"")+"\r\n"));
    assert.ok(calendarText.includes("DTEND;VALUE=DATE:"+endDate.replace(/-/g,"")+"\r\n"));
    assert.ok(calendarText.includes("UID:"+deadline.id+"@calendar.eyloai.vercel.app\r\n"));
    assert.ok(calendarText.includes("SUMMARY:Reviewed floating deadline\r\n"));
    for (const excluded of ["Unsaved calendar draft canary","Supplied official deadline",user.id,"VALARM","RRULE"]) assert.ok(!calendarText.includes(excluded));
    assert.equal(deadline.data.title,"Reviewed floating deadline");
    await page.getByLabel("Title",{exact:true}).fill("Reviewed floating deadline");
    console.log("PASS fixture: Calendar browser downloads saved iCalendar occurrence with floating dates and omits unsaved text, description and owner ID. External calendar import is not exercised.");
    await capture("calendar-all-day-mobile");
    console.log("PASS fixture: conference all-day date at UTC month boundary stays on day1 and survives Calendar editing in America/Los_Angeles.");
    await page.goto(host + "/tools/self-healing");
    await page
      .getByRole("button", {
        name: "Run diagnostics and bounded recovery retries",
      })
      .click();
    await page
      .getByText("responding · 1 attempt(s)", { exact: true })
      .first()
      .waitFor();
    assert.ok(recoveryCalls > 0);
    console.log(
      "PASS fixture: read-only recovery diagnostics use actual JSON checks and report results.",
    );
    await page.goto(host + "/tools/admin");
    await page
      .getByRole("button", { name: "Load authorized operations view" })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Administrator permission required." })
      .waitFor();
    console.log(
      "PASS fixture: Admin Operations denies an unauthorized account.",
    );
    await page.goto(host + "/tools/business");
    await page
      .getByRole("button", { name: "Load source-bound operating report" })
      .click();
    await page
      .getByRole("heading", { name: "Product fixture project", exact: true })
      .waitFor();
    await page
      .getByText("No research budget recorded", { exact: true })
      .waitFor();
    console.log(
      "PASS fixture: Business Intelligence reports actual loaded sources and missing budget explicitly.",
    );
    await page.goto(host + "/tools/developer");
    await page.getByLabel("Token name").fill("Fixture scope");
    await page
      .getByRole("checkbox", { name: "Product fixture project" })
      .check();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Create scoped token" }).click();
    await page.getByLabel("One-time token").waitFor();
    assert.match(
      await page.getByLabel("One-time token").inputValue(),
      /^eylo_pat_[0-9a-f]{64}$/,
    );
    assert.equal(tables.eylo_api_tokens.length, 1);
    page.once("dialog", (d) => d.accept());
    await page
      .getByRole("button", { name: "Revoke token", exact: true })
      .click();
    await page.getByText("Token revoked.", { exact: true }).waitFor();
    assert.ok(tables.eylo_api_tokens[0].revoked_at);
    console.log(
      "PASS fixture: Developer token issue stores only digest/scopes and revocation persists.",
    );
  }
  await page.goto(host + "/collaboration/connect");
  await page.getByLabel("Display name").fill("Opt-in fixture name");
  await page.getByLabel("Public bio").fill("Deliberate published bio");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Publish directory profile" }).click();
  await page
    .getByText("Directory profile published.", { exact: true })
    .waitFor();
  await page.getByLabel("Member", { exact: true }).selectOption(ownerB);
  await page.getByRole("button", { name: "Request connection" }).click();
  await page.getByText("Connection request saved.", { exact: true }).waitFor();
  tables.eylo_connections[0].status = "accepted";
  tables.eylo_connections[0].id ??= randomUUID();
  console.log(
    "PASS fixture: Connect opt-in directory and explicit connection request persistence.",
  );
  await page.goto(host + "/collaboration/teams");
  await page.getByLabel("Team name").fill("Fixture team");
  await page.getByRole("button", { name: "Create team", exact: true }).click();
  await page
    .getByText("Team created. Its owner manages invitations and roles.", {
      exact: true,
    })
    .waitFor();
  await page
    .getByLabel("Team", { exact: true })
    .selectOption(tables.eylo_teams[0].id);
  await page.getByLabel("Member", { exact: true }).selectOption(ownerB);
  await page
    .getByRole("button", { name: "Invite member", exact: true })
    .click();
  await page
    .getByText("Invitation saved. No email was sent.", { exact: true })
    .waitFor();
  console.log(
    "PASS fixture: Teams creation/invitation UI; actual consent/role/revocation SQL checked separately.",
  );
  await page.goto(host + "/collaboration/community");
  await page
    .getByLabel("Community post")
    .fill("Deliberately shared fixture post");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await page.getByText("Post published.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await page.getByLabel("Community post").fill("Fixture reply");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Publish post", exact: true }).click();
  await page.getByText("Fixture reply", { exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector("fieldset[disabled]"));
  const originalPost = tables.eylo_community_posts.find(row => row.body === "Deliberately shared fixture post");
  const reply = tables.eylo_community_posts.find(row => row.body === "Fixture reply");
  assert.ok(originalPost?.id, "original post persisted");
  assert.equal(reply?.parent_id, originalPost.id, "reply persisted with the original parent");
  console.log(
    "PASS fixture: Community deliberate publication and threaded reply persistence.",
  );
  await page.goto(host + "/collaboration/feedback");
  await page
    .getByLabel("Feedback", { exact: true })
    .fill("Fixture feedback tracking");
  await page
    .getByRole("button", { name: "Submit feedback", exact: true })
    .click();
  await page
    .getByText("Feedback saved to the EYLO queue.", { exact: true })
    .waitFor();
  assert.equal(tables.eylo_feedback[0].status, "submitted");
  console.log("PASS fixture: Feedback saved receipt and status tracking.");
  await page.goto(host + "/collaboration/peer-review");
  await page.getByLabel("Academic supervision revision").check();
  await page.getByLabel("Member", { exact: true }).selectOption(ownerB);
  const supervisionTitle = "Greek and English researcher supervision draft";
  const supervisionContent = "A deliberately supplied draft used to verify durable retry behavior.";
  await page.getByLabel("Submission title").fill(supervisionTitle);
  await page.getByLabel("Shared manuscript snapshot").fill(supervisionContent);
  loseNextSupervisionResponse = true;
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Share review snapshot", exact: true }).click();
  await page.getByRole("alert").getByText(/response was lost/i).waitFor();
  assert.equal(await page.getByLabel("Submission title").inputValue(), supervisionTitle,
    "failed submission preserves title draft");
  assert.equal(await page.getByLabel("Shared manuscript snapshot").inputValue(), supervisionContent,
    "failed submission preserves content draft");
  const failedRequestId = supervisionRpcCalls.at(-1)?.p_request_id;
  assert.match(failedRequestId ?? "", /^[0-9a-f-]{36}$/i, "submission assigned an idempotency key");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retry exact submission", exact: true }).click();
  await page.getByText("Review snapshot shared.", { exact: true }).waitFor();
  const retryPayload = supervisionRpcCalls.at(-1);
  assert.equal(retryPayload.p_request_id, failedRequestId,
    "retry after lost response reuses the same request identity");
  const savedSnapshot = tables.eylo_peer_submissions.find((row) => row.request_id === failedRequestId);
  assert.ok(savedSnapshot, "snapshot persisted after retry");
  assert.equal(savedSnapshot.user_id, user.id, "snapshot ownership comes from authenticated identity");
  assert.equal(savedSnapshot.reviewer_id, ownerB, "snapshot targets selected reviewer");
  assert.equal(savedSnapshot.title, "EYLO Supervision · v1 · " + supervisionTitle);
  assert.equal(savedSnapshot.content, supervisionContent);
  assert.equal(savedSnapshot.authorization_connection_id, tables.eylo_connections[0].id,
    "accepted collaboration relationship is bound to the snapshot");
  assert.equal(await page.getByLabel("Submission title").inputValue(), "",
    "confirmed success clears the title draft");
  assert.equal(await page.getByLabel("Shared manuscript snapshot").inputValue(), "",
    "confirmed success clears the content draft");
  assert.equal(tables.eylo_peer_submissions.filter((row) => row.request_id === failedRequestId).length, 1,
    "lost response retry does not create duplicates");
  await page.reload();
  await page.getByText("Read shared manuscript", { exact: true }).first().click();
  await page.getByText(supervisionContent, { exact: true }).waitFor();
  const duplicate = await page.evaluate(async ({ sb, payload }) => {
    const response = await fetch(sb + "/rest/v1/rpc/submit_supervision_snapshot", {
      method: "POST",
      headers: { apikey: "products-public-fixture", authorization: "Bearer product-fixture-access-token", "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { sb, payload: retryPayload });
  assert.equal(duplicate.body.id, savedSnapshot.id, "same exact request returns canonical persisted snapshot");
  const conflict = await page.evaluate(async ({ sb, payload }) => {
    const response = await fetch(sb + "/rest/v1/rpc/submit_supervision_snapshot", {
      method: "POST",
      headers: { apikey: "products-public-fixture", authorization: "Bearer product-fixture-access-token", "content-type": "application/json" },
      body: JSON.stringify({ ...payload, p_content: payload.p_content + " changed" }),
    });
    return { status: response.status, body: await response.json() };
  }, { sb, payload: retryPayload });
  assert.equal(conflict.body.code, "22023", "conflicting payload is rejected");
  const unauthorized = await page.evaluate(async ({ sb, payload }) => {
    const response = await fetch(sb + "/rest/v1/rpc/submit_supervision_snapshot", {
      method: "POST",
      headers: { apikey: "products-public-fixture", authorization: "Bearer outsider-fixture-access-token", "content-type": "application/json" },
      body: JSON.stringify({ ...payload, p_request_id: crypto.randomUUID(), p_reviewer_id: "00000000-0000-4000-8000-000000000001" }),
    });
    return { status: response.status, body: await response.json() };
  }, { sb, payload: retryPayload });
  assert.equal(unauthorized.body.code, "42501", "unauthorized requester cannot submit as another owner");
  assert.equal(tables.eylo_peer_submissions.filter((row) => row.request_id === failedRequestId).length, 1,
    "conflict and unauthorized calls do not add records");
  console.log("PASS fixture: Supervision snapshots preserve failed drafts, bind accepted reviewer authorization, and enforce idempotent retry/conflict/ownership behavior.");
  await page.goto(host + "/collaboration/peer-review");
  await page.getByLabel("Member", { exact: true }).selectOption(ownerB);
  await page.getByLabel("Submission title").fill("Shared fixture manuscript");
  await page
    .getByLabel("Shared manuscript snapshot")
    .fill("Only this deliberate snapshot is shared.");
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Share review snapshot", exact: true })
    .click();
  await page.getByText("Review snapshot shared.", { exact: true }).waitFor();
  assert.equal(tables.eylo_peer_submissions[0].reviewer_id, ownerB);
  await capture("peer-review-mobile");
  console.log(
    "PASS fixture: Peer Review explicit snapshot sharing to an accepted connection; real draft privacy SQL checked separately.",
  );
  await page.goto(host + "/offline");
  // The account-bound Offline component deliberately remounts on session restoration.
  // Wait for the authenticated prepare control before entering a private passphrase.
  const prepareSnapshot = page.getByRole("button", { name: "Prepare encrypted snapshot while online", exact: true });
  await prepareSnapshot.and(page.locator(":enabled")).waitFor();
  await page.getByLabel("Offline passphrase").fill("Fixture offline passphrase");
  assert.equal(await page.getByLabel("Offline passphrase").inputValue(), "Fixture offline passphrase");
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Prepare encrypted snapshot while online" })
    .click();
  await page
    .getByText(
      "Encrypted snapshot and static Offline shell prepared. Test an offline reload before relying on it.",
      { exact: true },
    )
    .waitFor();
  const ciphertext = await page.evaluate(
    () =>
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("eylo:offline:v1:"),
      )?.[1],
  );
  assert.ok(ciphertext);
  assert.equal(ciphertext.includes("Private offline memory canary"), false);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { name: "Offline", exact: true }).waitFor();
  await page
    .getByLabel("Stored account snapshot")
    .selectOption("eylo:offline:v1:" + user.id);
  await page
    .getByLabel("Offline passphrase")
    .fill("Fixture offline passphrase");
  await page
    .getByRole("button", { name: "Unlock locally", exact: true })
    .click();
  await page
    .getByText("Private offline memory canary supplied by user.", {
      exact: true,
    })
    .waitFor();
  await page
    .getByRole("button", { name: "Lock snapshot", exact: true })
    .click();
  assert.equal(
    await page
      .getByText("Private offline memory canary supplied by user.", {
        exact: true,
      })
      .count(),
    0,
  );
  await context.setOffline(false);
  console.log(
    "PASS fixture: production static shell survives offline reload; encrypted snapshot unlock/lock works with no plaintext-at-rest.",
  );
  if (process.env.EYLO_E2E_ARTIFACT_DIR) {
    await mkdir(process.env.EYLO_E2E_ARTIFACT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(
        process.env.EYLO_E2E_ARTIFACT_DIR,
        "products-offline-mobile.png",
      ),
      fullPage: true,
    });
  }
  if (!process.env.EYLO_COLLAB_ONLY) {
    await context.setOffline(false);
    // The Offline proof deliberately removed Auth credentials. Sign in again
    // through the actual login flow before testing password reauthentication.
    await page.goto(host+"/login?from=%2Faccount-deletion");
    await page.getByLabel("Email address").fill(user.email);
    await page.getByLabel("Password",{exact:true}).fill("Fixture-password-123");
    await page.getByRole("button",{name:"Continue with password",exact:true}).click();
    await page.waitForURL(url=>url.pathname==="/account-deletion");
    await page.getByLabel("Current password",{exact:true}).waitFor();
    await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:"eylo:offline:v1:"+user.id,value:ciphertext});
    await page.evaluate(({owner,other})=>{
      localStorage.setItem('eylo.research-data-catalog.v1:'+owner,'private catalog canary');
      localStorage.setItem('eylo.research-data-catalog.v1:'+other,'other catalog retained');
      sessionStorage.setItem('eylo:notes:draft:'+owner+':new','private draft canary');
      sessionStorage.setItem('eylo:notes:draft:'+other+':new','other draft retained');
      localStorage.setItem('eyra_future_me_goal','private derived goal canary');
    },{owner:user.id,other:ownerB});
    await page.getByRole("heading",{name:"Delete your EYLO account",exact:true}).waitFor();
    const deletionButton=page.getByRole("button",{name:"Confirm permanent account deletion",exact:true});
    assert.equal(await deletionButton.isDisabled(),true);
    await page.getByLabel("Current password",{exact:true}).fill("Fixture-deletion-password");
    await page.getByLabel("Type DELETE MY EYLO ACCOUNT",{exact:true}).fill("DELETE MY EYLO ACCOUNT");
    await page.getByLabel("I understand that deletion is permanent and saved files will be removed.",{exact:true}).check();
    page.once("dialog",dialog=>dialog.dismiss());await deletionButton.click();assert.equal(deletionBegins,0);
    page.once("dialog",dialog=>dialog.accept());await deletionButton.click();
    await page.getByRole("region",{name:"Deletion progress"}).waitFor();assert.equal(deletionBegins,1);
    const receiptDownloadEvent=page.waitForEvent("download");await page.getByRole("button",{name:"Download private deletion receipt",exact:true}).click();
    const receiptDownload=await receiptDownloadEvent,receiptStream=await receiptDownload.createReadStream();let receiptText="";for await(const chunk of receiptStream)receiptText+=chunk;
    assert.equal(JSON.parse(receiptText).receipt_token,deletionReceipt);assert.equal(receiptText.includes("password"),false);
    await page.getByRole("button",{name:"Continue confirmed deletion",exact:true}).click();
    await page.getByRole("alert").filter({hasText:"Deletion is not confirmed"}).waitFor();
    await page.getByRole("button",{name:"Continue confirmed deletion",exact:true}).click();
    await page.getByRole("heading",{name:"Account deletion confirmed",exact:true}).waitFor();
    await page.waitForFunction(()=>!Object.keys(localStorage).some(key=>key.startsWith("eylo:offline:v1:")));
    assert.equal(deletionBegins,1);assert.equal(deletionResumes,3);
    const localDeletionCleanup=await page.evaluate(({owner,other})=>({catalog:localStorage.getItem('eylo.research-data-catalog.v1:'+owner),draft:sessionStorage.getItem('eylo:notes:draft:'+owner+':new'),legacy:localStorage.getItem('eyra_future_me_goal'),otherCatalog:localStorage.getItem('eylo.research-data-catalog.v1:'+other),otherDraft:sessionStorage.getItem('eylo:notes:draft:'+other+':new')}),{owner:user.id,other:ownerB});
    assert.deepEqual(localDeletionCleanup,{catalog:null,draft:null,legacy:null,otherCatalog:'other catalog retained',otherDraft:'other draft retained'});
    await capture("account-deletion-complete-mobile");
    console.log("PASS fixture: deletion typed confirmation and cancelled confirmation, fresh Auth, private receipt download, interrupted retry without duplicate begin, confirmed completion and local offline/session cleanup. Actual hosted deletion is not exercised.");
  }
  console.log(
    process.env.EYLO_COLLAB_ONLY
      ? "PASS: focused collaboration/offline fixture retest only."
      : "PASS: all22 product workflows exercised with synthetic Auth/PostgREST/AI transport; hosted staging and real providers remain unverified.",
  );
} catch (error) {
  if (page) {
    console.log(
      "FIXTURE FAILURE VIEW:",
      (await page.locator("body").innerText()).slice(-7000),
    );
    console.log(
      "ROOT WIDTH:",
      await page.evaluate(() => ({
        inner: innerWidth,
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        table: document.querySelector("table")?.parentElement
          ? {
              client: document.querySelector("table").parentElement.clientWidth,
              scroll: document.querySelector("table").parentElement.scrollWidth,
              overflow: getComputedStyle(
                document.querySelector("table").parentElement,
              ).overflowX,
            }
          : null,
      })),
    );
    console.log(
      "OVERFLOW ELEMENTS:",
      await page.evaluate(() =>
        Array.from(document.querySelectorAll("body *"))
          .map((node) => ({
            tag: node.tagName,
            cls: node.className,
            left: node.getBoundingClientRect().left,
            right: node.getBoundingClientRect().right,
            width: node.getBoundingClientRect().width,
          }))
          .filter((row) => row.right > innerWidth + 1 && row.width > 0)
          .slice(0, 12),
      ),
    );
    console.log(
      "STATIC CACHE:",
      await page.evaluate(async () => {
        const cache = await caches.open("eylo-offline-shell-v1");
        return (await cache.keys()).map(
          (request) => new URL(request.url).pathname,
        );
      }),
    );
  }
  throw error;
} finally {
  if (browser) await browser.close();
  server?.kill("SIGTERM");
}
