import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const out = await mkdtemp(path.join(tmpdir(), "eylo-company-pages-"));
const env = {
  ...process.env,
  EYLO_GITHUB_PAGES: "true",
  VITE_SUPABASE_URL: "https://eylo-landing-fixture.supabase.co",
  VITE_SUPABASE_ANON_KEY: "company-browser-public-fixture",
};
const origin = `http://127.0.0.1:${port}`,
  base = origin + "/eyloai/";
let browser, server;
async function screenshot(page, name) {
  const dir = process.env.EYLO_E2E_ARTIFACT_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.screenshot({
    path: path.join(dir, name + ".png"),
    fullPage: true,
  });
}
try {
  const build = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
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
  const [code] = await once(build, "exit");
  assert.equal(code, 0, output.slice(-3000));
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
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
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      if ((await fetch(base)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(ready, "production Pages preview starts");
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  // Font connectivity must not be required for navigation or rendering.
  await context.route("https://fonts.googleapis.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await context.route("**/api/capabilities", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ contact: false }),
    }),
  );
  const page = await context.newPage(),
    errors = [],
    badAssets = [];
  let authRequests = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      response.url().startsWith(origin) &&
      /\/(assets|brand|product-previews)\//.test(response.url())
    )
      badAssets.push(response.url());
  });
  page.on("request", (request) => {
    if (request.url().includes("/auth/v1/")) authRequests++;
  });
  await page.goto(base);
  await page.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(
    await page.getByRole("complementary", { name: "Choose your EYLO appearance" }).count(),
    0,
    "appearance preferences remain optional and do not obscure the first visit",
  );
  const workspacePreview = page.locator("#preview-panel-workspace img");
  await workspacePreview.waitFor();
  await page.waitForFunction(() => {
    const image = document.querySelector("#preview-panel-workspace img");
    return image?.complete && image.naturalWidth > 0;
  });
  assert.match(await workspacePreview.getAttribute("alt"), /synthetic example records/);
  await screenshot(page, "company-landing-desktop");
  if (process.env.EYLO_E2E_ARTIFACT_DIR)
    await page.locator("#ecosystem").screenshot({
      path: path.join(
        process.env.EYLO_E2E_ARTIFACT_DIR,
        "product-ecosystem-desktop.png",
      ),
    });
  assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
  assert.match(
    await page.getByRole("heading", { level: 1 }).innerText(),
    /Your research,\s*all in one place/,
  );
  assert.equal(
    await page.locator('link[rel="canonical"]').getAttribute("href"),
    "https://panagiotagrosdouli.github.io/eyloai/",
  );
  for (const heading of [
    "Find it. Think it through. Move it forward.",
    "Explore the EYLO ecosystem.",
    "Your research keeps its thread.",
    "Students. Academics. Researchers.",
    "Start exploring. Keep moving.",
  ])
    assert.ok(
      (await page.getByRole("heading").filter({ hasText: heading }).count()) >
        0,
    );
  const ecosystem = page.locator("#ecosystem");
  const productLinks = [
    ["Research discovery", "/discover"],
    ["Find researchers", "/academics"],
    ["Projects", "/register?from=%2Fprojects"],
    ["Library", "/register?from=%2Flibrary"],
    ["Study planner", "/register?from=%2Fstudy-planner"],
    ["Funding and calls", "/careers"],
  ];
  for (const [title, destination] of productLinks) {
    const link = ecosystem.getByRole("link", { name: new RegExp("^" + title + " ") });
    await link.waitFor();
    assert.equal(await link.getAttribute("href"), "/eyloai" + destination);
  }
  assert.equal(await ecosystem.getByRole("link").count(), 8);
  assert.equal(await ecosystem.getByRole("searchbox").count(), 0);
  assert.equal(await ecosystem.getByRole("link", { name: "Find your workflow" }).getAttribute("href"), "/eyloai/products");
  await screenshot(page, "company-landing-product-entry");
  assert.equal(await page.getByRole("searchbox", { name: "Find a product or task" }).count(), 0);
  assert.equal(await page.getByRole("heading", { name: "Admin Operations", exact: true }).count(), 0);
  assert.equal(await page.getByRole("heading", { name: "API & Developer Hub", exact: true }).count(), 0);
  await ecosystem.getByRole("link", { name: "Find your workflow" }).click();
  await page.getByRole("heading", { name: "Tools for the work around research." }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/eyloai/products");
  const productSearch = page.getByRole("searchbox", { name: "Find a product or task" });
  await productSearch.fill("literature review");
  await page.getByRole("heading", { name: "Literature review protocol" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Projects", exact: true }).count(), 0);
  await productSearch.fill("zz-no-such-eylo-workflow-zz");
  await page.getByRole("heading", { name: "No matching workflows" }).waitFor();
  await page.getByRole("button", { name: "Show all workflows" }).click();
  assert.equal(await productSearch.inputValue(), "");
  await page.getByRole("button", { name: "Learning", exact: true }).click();
  assert.equal(
    await page.getByRole("button", { name: "Learning", exact: true }).getAttribute("aria-pressed"),
    "true",
  );
  await page.getByRole("region", { name: "Learning", exact: true }).waitFor();
  assert.equal(await page.getByRole("status").innerText(), "5 workflows");
  await screenshot(page, "public-products-learning-filter");
  await page.getByRole("heading", { name: "Study planner", exact: true }).waitFor();
  await page.getByRole("button", { name: "All", exact: true }).click();
  assert.equal(await page.getByRole("status").innerText(), "46 workflows");
  for (const link of await page.locator('a[href^="#"]').all()) {
    const href = await link.getAttribute("href");
    assert.equal(
      await page.locator(href).count(),
      1,
      href + " has a destination",
    );
  }
  await page.goto(base);
  await page.getByRole("heading", { level: 1 }).waitFor();
  const discover = page.getByRole("tab", { name: "Discover", exact: true });
  await discover.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page
      .getByRole("tab", { name: "Workspace", exact: true })
      .getAttribute("aria-selected"),
    "true",
  );
  await page
    .getByRole("tabpanel")
    .filter({ hasText: "Keep the thread." })
    .waitFor({ state: "visible" });
  await page.keyboard.press("End");
  assert.equal(
    await page
      .getByRole("tab", { name: "EYRA", exact: true })
      .getAttribute("aria-selected"),
    "true",
  );
  await page
    .getByRole("tabpanel")
    .filter({ hasText: "Think it through." })
    .waitFor({ state: "visible" });
  const eyraPreview = page.locator("#preview-panel-eyra img");
  await page.waitForFunction(() => {
    const image = document.querySelector("#preview-panel-eyra img");
    return image?.complete && image.naturalWidth > 0;
  });
  await screenshot(page, "product-preview-eyra-desktop-light");
  await page.keyboard.press("Home");
  assert.equal(await discover.getAttribute("aria-selected"), "true");
  const discoverPreview = page.locator("#preview-panel-discover img");
  await page.waitForFunction(() => {
    const image = document.querySelector("#preview-panel-discover img");
    return image?.complete && image.naturalWidth > 0;
  });
  await screenshot(page, "product-preview-discover-desktop-light");
  await page.getByRole("tab", { name: "Workspace", exact: true }).click();
  await screenshot(page, "product-preview-workspace-desktop-light");
  const question = page
    .locator("summary")
    .filter({ hasText: "Can I explore before creating an account?" });
  await question.focus();
  await page.keyboard.press("Enter");
  assert.equal(await question.evaluate((el) => el.parentElement.open), true);
  await page.keyboard.press("Enter");
  assert.equal(await question.evaluate((el) => el.parentElement.open), false);
  assert.equal(authRequests, 0, "public company landing never calls Auth");
  await screenshot(page, "company-landing-desktop");
  // A first-time visitor can choose an appearance without signing in.
  await page.getByRole("complementary", { name: "Choose your EYLO appearance" }).waitFor();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("light")), true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("eylo_prefs")).theme), "light");
  assert.equal(await page.getByRole("complementary", { name: "Choose your EYLO appearance" }).count(), 0);
  // Theme uses the canonical preference and survives route changes and reloads.
  await page
    .getByRole("button", { name: "Switch to night mode", exact: true })
    .click();
  assert.equal(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    true,
  );
  assert.equal(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("eylo_prefs")).theme,
    ),
    "dark",
  );
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".eylo-company"))
        .backgroundColor === "rgb(16, 29, 44)",
  );
  assert.equal(
    await page
      .locator(".eylo-company")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(16, 29, 44)",
  );
  await screenshot(page, "company-landing-night");
  await page.reload();
  assert.equal(await page.getByRole("complementary", { name: "Choose your EYLO appearance" }).count(), 0,
    "existing saved preference suppresses first-visit chooser");
  await page
    .getByRole("button", { name: "Switch to day mode", exact: true })
    .waitFor();
  for (const route of [
    "company",
    "contact",
    "plans",
    "products",
    "discover",
    "find-researchers",
    "login",
    "register",
    "forgot-password",
  ]) {
    await page.goto(base + route);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
      true,
    );
    assert.equal(
      await page
        .locator(".eylo-company")
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      ["login", "register", "forgot-password"].includes(route)
        ? "rgb(21, 38, 56)"
        : "rgb(16, 29, 44)",
    );
    if (route === "contact") {
      await page.getByText("Message delivery is not enabled right now.").waitFor();
      assert.equal(await page.getByRole("button", { name: "Send your message" }).isDisabled(), true);
      const retry = page.getByRole("button", { name: "Check availability again" });
      await retry.click();
      await page.getByText("Message delivery is not enabled right now.").waitFor();
      assert.equal(await page.getByRole("button", { name: "Send your message" }).isDisabled(), true);
    }
    if (route === "plans") {
      await page.getByText("$19", { exact: true }).waitFor();
      await page
        .getByText(/Paid subscriptions are not available yet/)
        .waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: /checkout|buy|subscribe/i })
          .count(),
        0,
      );
      await screenshot(page, "company-plans-night");
    }
    if (route === "products") await screenshot(page, "company-products-directory-night");
    if (route === "login") {
      await page.getByRole("complementary", { name: "How EYLO helps you move forward" }).waitFor();
      assert.equal(
        await page
          .locator(".eylo-company-auth .bg-slate-50")
          .evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(28, 53, 74)",
        "auth explanation has a legible night surface",
      );
      await screenshot(page, "company-login-night");
    }
    if (route === "register") {
      await page.getByRole("complementary", { name: "How EYLO helps you move forward" }).waitFor();
      await screenshot(page, "company-register-night");
    }
    if (["login", "register", "forgot-password"].includes(route)) {
      await page.getByRole("button", { name: "Switch to day mode", exact: true }).click();
      await screenshot(page, "company-" + route + "-day");
      await page.getByRole("button", { name: "Switch to night mode", exact: true }).click();
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.waitForFunction(
      () =>
        innerWidth === 320 &&
        document.documentElement.scrollWidth <= innerWidth + 1,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      route + " night layout fits 320px",
    );
    if (["login", "register", "forgot-password"].includes(route)) {
      assert.equal(await page.getByRole("complementary", { name: "How EYLO helps you move forward" }).count(), 0, "auth journey panel stays out of the compact form layout");
      await screenshot(page, "company-" + route + "-mobile-night");
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await page.goto(base);
  await page
    .getByRole("button", { name: "Switch to day mode", exact: true })
    .click();
  for (const width of [1920, 1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "no root overflow at " + width,
    );
  }
  await page.goto(base + "products");
  await page.getByRole("heading", { name: "Tools for the work around research." }).waitFor();
  for (const width of [1920, 1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      "public product directory has no root overflow at " + width,
    );
    if (width === 1440) await screenshot(page, "public-products-desktop-light");
    if (width === 390) await screenshot(page, "public-products-mobile-light");
  }
  await page.goto(base);
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "no root overflow at " + width,
    );
    const menu = page.locator('button[aria-controls="company-mobile-nav"]');
    await menu.click();
    assert.equal(await menu.getAttribute("aria-expanded"), "true");
    await page.keyboard.press("Escape");
    assert.equal(
      await page
        .getByRole("button", { name: "Open menu", exact: true })
        .getAttribute("aria-expanded"),
      "false",
    );
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.getAttribute("aria-label"),
      ),
      "Open menu",
    );
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
    await page
      .getByRole("navigation", { name: "Mobile navigation", exact: true })
      .getByRole("link", { name: "What EYLO does", exact: true })
      .click();
    assert.equal(
      await page
        .getByRole("button", { name: "Open menu", exact: true })
        .getAttribute("aria-expanded"),
      "false",
    );
    assert.equal(new URL(page.url()).hash, "#how-it-works");
    for (const tab of ["Workspace", "EYRA", "Discover"]) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "preview " + tab + " fits " + width,
      );
      if (width === 390) await screenshot(page, "product-preview-" + tab.toLowerCase() + "-mobile-light");
    }
    if (width === 390) {
      await page
        .getByRole("button", { name: "Switch to night mode", exact: true })
        .click();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "night layout fits mobile",
      );
      await screenshot(page, "company-landing-mobile-night");
      if (process.env.EYLO_E2E_ARTIFACT_DIR)
        await page.locator("#ecosystem").screenshot({
          path: path.join(
            process.env.EYLO_E2E_ARTIFACT_DIR,
            "product-ecosystem-mobile-night.png",
          ),
        });
      await page
        .getByRole("button", { name: "Switch to day mode", exact: true })
        .click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await screenshot(page, "company-landing-mobile");
      if (process.env.EYLO_E2E_ARTIFACT_DIR)
        await page.locator("#ecosystem").screenshot({
          path: path.join(
            process.env.EYLO_E2E_ARTIFACT_DIR,
            "product-ecosystem-mobile.png",
          ),
        });
    }
  }
  await page.goto(base);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent),
    "Skip to content",
  );
  await page.keyboard.press("Enter");
  assert.equal(
    await page.evaluate(() => document.activeElement?.id),
    "main-content",
  );
  await page
    .getByRole("navigation", { name: "The company", exact: true })
    .getByRole("link", { name: "What we do", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "From questions to clarity.", exact: true })
    .waitFor();
  assert.equal(new URL(page.url()).pathname, "/eyloai/company/what-we-do");
  await page.goto(base);
  await page
    .getByRole("navigation", { name: "Let’s connect", exact: true })
    .getByRole("link", { name: "Contact EYLO", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Get in touch.", exact: true })
    .waitFor();
  assert.ok(
    (
      await page
        .getByRole("img", { name: "EYLO", exact: true })
        .getAttribute("src")
    ).startsWith("/eyloai/brand/"),
  );
  await page.goto(`${base}products`);
  await page
    .locator("#ecosystem")
    .getByRole("link", { name: /^Workspace / })
    .click();
  await page
    .getByRole("heading", {
      name: "Create your private workspace",
      exact: true,
    })
    .waitFor();
  assert.equal(new URL(page.url()).pathname, "/eyloai/register");
  assert.equal(new URL(page.url()).searchParams.get("from"), "/projects");
  await page.goto(base);
  await page
    .getByRole("navigation", { name: "The platform", exact: true })
    .getByRole("link", { name: "Create a workspace", exact: true })
    .click();
  await page
    .getByRole("heading", {
      name: "Create your private workspace",
      exact: true,
    })
    .waitFor();
  assert.equal(new URL(page.url()).pathname, "/eyloai/register");
  await page.goto(base);
  await page
    .locator("#getting-started + section a")
    .click();
  assert.equal(new URL(page.url()).pathname, "/eyloai/register");
  await page.goto(base);
  const researchInput = page.getByRole("searchbox", { name: "What are you researching?" });
  await researchInput.fill("climate & health");
  await researchInput.press("Enter");
  await page.waitForURL(url => url.pathname === "/eyloai/discover" && url.searchParams.get("q") === "climate & health");
  await page.evaluate(() =>
    localStorage.setItem(
      "eylo_prefs",
      JSON.stringify({
        theme: "system",
        language: "en",
        notifications_browser: true,
      }),
    ),
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(base);
  await page
    .getByRole("button", { name: "Switch to day mode", exact: true })
    .waitFor();
  await page.emulateMedia({ colorScheme: "light" });
  await page
    .getByRole("button", { name: "Switch to night mode", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Switch to night mode", exact: true })
    .click();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("eylo_prefs")).notifications_browser,
    ),
    true,
    "theme preserves other preferences",
  );
  const blockedStoragePage = await context.newPage();
  blockedStoragePage.on("pageerror", (error) => errors.push(error.message));
  await blockedStoragePage.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage unavailable", "SecurityError");
    };
  });
  await blockedStoragePage.goto(base);
  await blockedStoragePage
    .getByRole("button", { name: "Switch to day mode", exact: true })
    .click();
  assert.equal(
    await blockedStoragePage.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    false,
    "theme remains usable without storage",
  );
  await blockedStoragePage.close();
  assert.deepEqual(badAssets, [], "all brand/build assets load under /eyloai/");
  assert.deepEqual(errors, [], "no uncaught browser errors");
  console.log(
    "PASS: production Pages company landing; day/night/system themes, persistence, preserved preferences and blocked-storage fallback; public/company/contact/plans/discovery/researcher/auth routes at mobile320; landing layouts320/390/768/1024/1440; keyboard tabs/menu/FAQ/skip link; shared planned prices and no purchase controls; base-aware assets. No Auth submission, contact message or checkout.",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
