import { viteCli } from './fixtures/vite-cli.mjs';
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
  const [code] = await once(build, "exit");
  assert.equal(code, 0, output.slice(-3000));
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
      /\/(assets|brand)\//.test(response.url())
    )
      badAssets.push(response.url());
  });
  page.on("request", (request) => {
    if (request.url().includes("/auth/v1/")) authRequests++;
  });
  await page.goto(base);
  await page.getByRole("heading", { level: 1 }).waitFor();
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
    /^Your research,\s*all in one place\.$/,
  );
  assert.equal(
    await page.locator('link[rel="canonical"]').getAttribute("href"),
    "https://panagiotagrosdouli.github.io/eyloai/",
  );
  const sitemap = await page.request.get(base + "sitemap.xml");
  assert.equal(sitemap.ok(), true);
  const sitemapBody = await sitemap.text();
  assert.match(sitemapBody, /<loc>https:\/\/panagiotagrosdouli\.github\.io\/eyloai\/academics\/<\/loc>/);
  assert.doesNotMatch(sitemapBody, /eyloai\.vercel\.app/);
  const routeHtml = await page.request.get(base + "company/vision/");
  assert.equal(routeHtml.ok(), true);
  assert.match(await routeHtml.text(), /<title>Our vision \| EYLO<\/title>/);
  const robots = await page.request.get(base + "robots.txt");
  assert.match(await robots.text(), /Sitemap: https:\/\/panagiotagrosdouli\.github\.io\/eyloai\/sitemap\.xml/);
  const favicon = page.locator('link[rel="icon"]');
  assert.equal(await favicon.getAttribute("href"), "/eyloai/brand/eylo-mark.svg");
  const iconResponse = await page.request.get(new URL("/eyloai/brand/eylo-mark.svg", base).href);
  assert.equal(iconResponse.ok(), true);
  const iconBody = await iconResponse.text();
  assert.match(iconBody, /<svg[\s\S]*<title id="title">EYLO<\/title>/);
  const markResponse = await page.request.get(new URL("/eyloai/brand/eylo-identity-symbol.svg", base).href);
  assert.equal(markResponse.ok(), true);
  const panels = (await markResponse.text()).match(/<path fill="[^"]+" d="[^"]+"\/>/g);
  assert.equal(panels.length, 1);
  for (const name of ["eylo-light.svg", "eylo-dark.svg", "eylo-app-icon.svg"]) {
    const response = await page.request.get(new URL("/eyloai/brand/" + name, base).href);
    assert.equal(response.ok(), true);
    const asset = await response.text();
    for (const panel of panels) {
      assert.ok(asset.includes(name === "eylo-dark.svg" ? panel.match(/d="[^"]+"/)[0] : panel));
      assert.ok(iconBody.includes(panel));
    }
  }
  for (const heading of [
    "Every line points to its source.",
    "Explore the workspace",
    "Think further with EYRA.",
    "For the global academic community.",
    "Make room for your next idea.",
  ])
    assert.ok(
      (await page.getByRole("heading").filter({ hasText: heading }).count()) >
        0,
    );
  const ecosystem = page.locator("#ecosystem");
  const productLinks = [
    ["Research", "/discover"],
    ["Researchers", "/academics"],
    ["Opportunities", "/careers"],
    ["Workspace", "/register?from=%2Fprojects"],
    ["Library", "/register?from=%2Flibrary"],
    ["Writing", "/register?from=%2Fdocuments%2Fnew"],
    ["Data & Statistics", "/register?from=%2Flabs%2Fdata"],
    ["Career", "/register?from=%2Fcv-builder"],
    ["Learning", "/register?from=%2Flearn"],
  ];
  for (const [title, destination] of productLinks) {
    const link = ecosystem.getByRole("link", { name: new RegExp("^" + title + " ") });
    await link.waitFor();
    assert.equal(await link.getAttribute("href"), "/eyloai" + destination);
  }
  assert.equal(await ecosystem.getByRole("link").count(), 11);
  assert.equal(await ecosystem.getByRole("searchbox").count(), 0);
  assert.equal(await ecosystem.getByRole("button", { name: /Show all .* workflows/ }).count(), 0);
  assert.equal(await ecosystem.getByText("Account required", { exact: true }).count(), 0);
  await screenshot(page, "company-landing-product-entry");
  for (const link of await page.locator('a[href^="#"]').all()) {
    const href = await link.getAttribute("href");
    assert.equal(
      await page.locator(href).count(),
      1,
      href + " has a destination",
    );
  }
  // The reader runs the product's own rules on the labelled example, then on pasted text.
  const reader = page.locator("#reader");
  await reader.getByText("An example abstract, invented for this page.").waitFor();
  const sample = reader.getByRole("button", { name: /^Sample/ });
  await sample.focus();
  await page.keyboard.press("Enter");
  assert.equal(await sample.getAttribute("aria-pressed"), "true");
  assert.match(await reader.locator("mark[data-on]").innerText(), /128 adults were randomly assigned/);
  const paste = reader.getByLabel("Try it with an abstract you know");
  const read = reader.getByRole("button", { name: "Read this abstract" });
  assert.equal(await read.isDisabled(), true);
  await paste.fill("We describe a new archive. The archive is open to readers.");
  await read.click();
  await reader.getByText("Your abstract", { exact: true }).waitFor();
  assert.equal(await reader.getByText("Not stated in the abstract").count(), 3, "nothing is invented");
  assert.equal(await reader.locator("mark").count(), 0);
  await reader.getByRole("button", { name: "Show the example again" }).click();
  await reader.getByRole("button", { name: /^Finding/ }).waitFor();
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
  // First visits have no fixed appearance chooser covering the research UI.
  assert.equal(await page.getByRole("complementary", { name: "Choose your EYLO appearance" }).count(), 0);
  // Respect the current system preference and let the visitor switch explicitly.
  const dayToggle = page.getByRole("button", { name: "Switch to day mode", exact: true });
  if (await dayToggle.count()) await dayToggle.click();
  else {
    await page.getByRole("button", { name: "Switch to night mode", exact: true }).click();
    await dayToggle.click();
  }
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
        .backgroundColor === "rgb(14, 27, 43)",
  );
  assert.equal(
    await page
      .locator(".eylo-company")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(14, 27, 43)",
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
      "rgb(14, 27, 43)",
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
        .getByText(/Checkout becomes available when/)
        .waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: /checkout|buy|subscribe/i })
          .count(),
        0,
      );
      await screenshot(page, "company-plans-night");
    }
    if (route === "login") {
      assert.equal(
        await page
          .locator(".eylo-company-auth .eylo-auth-card div").filter({ hasText: /^Use your password or request/ }).and(page.locator('[class~="bg-[var(--company-soft)]"]'))
          .evaluate((el) => getComputedStyle(el).backgroundColor),
        await page.locator(".eylo-company-auth").evaluate(el => {
          const probe = document.createElement("span");
          probe.style.backgroundColor = "var(--company-soft)";
          el.append(probe);
          const color = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return color;
        }),
        "auth explanation has a legible night surface",
      );
      await screenshot(page, "company-login-night");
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
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await page.goto(base);
  await page
    .getByRole("button", { name: "Switch to day mode", exact: true })
    .click();
  for (const width of [1920, 1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const horizontalLayout = await page.evaluate(() => ({
      innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      overflowingElements: [...document.querySelectorAll("body *")]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            id: element.id || undefined,
            className:
              typeof element.className === "string"
                ? element.className.slice(0, 120)
                : undefined,
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
          };
        })
        .filter(
          (element) =>
            element.right > innerWidth + 1 ||
            element.left < -1 ||
            element.scrollWidth > element.clientWidth + 1,
        )
        .slice(0, 12),
    }));
    assert.ok(
      horizontalLayout.documentWidth <= horizontalLayout.innerWidth + 1,
      "no root overflow at " + width + ": " + JSON.stringify(horizontalLayout),
    );
  }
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
      .getByRole("link", { name: "Products", exact: true })
      .click();
    assert.equal(
      await page
        .getByRole("button", { name: "Open menu", exact: true })
        .getAttribute("aria-expanded"),
      "false",
    );
    assert.equal(new URL(page.url()).hash, "#ecosystem");
    for (const field of ["Design", "Sample", "Finding"]) {
      await page.locator("#reader").getByRole("button", { name: new RegExp("^" + field) }).click();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        field + " sentence fits " + width,
      );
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
  await page.goto(`${base}#ecosystem`);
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
    .locator("#about")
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
    .getByRole("link", { name: "Explore EYLO", exact: true })
    .first()
    .click();
  assert.equal(new URL(page.url()).pathname, "/eyloai/discover");
  await page.goto(base);
  const eyraEntry = page.locator("#about").getByRole("link", { name: "Open EYRA", exact: true });
  await eyraEntry.waitFor({ state: "visible" });
  assert.equal(await eyraEntry.count(), 1);
  await eyraEntry.click();
  await page.getByRole("heading", { name: "Create your private workspace", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/eyloai/register");
  assert.equal(new URL(page.url()).searchParams.get("from"), "/home?eyra=open");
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
  await blockedStoragePage.getByRole("combobox", { name: "Language" }).selectOption("el");
  await blockedStoragePage.getByText("Η επιλογή ισχύει μόνο σε αυτή τη σελίδα.").waitFor();
  await blockedStoragePage.close();
  await page.goto(base);
  await page.getByRole("combobox", { name: "Language" }).selectOption("el");
  await page.getByRole("searchbox", { name: "Τι ερευνάς;" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { level: 1, name: /Η έρευνά σου/ }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("eylo_prefs")).notifications_browser), true);
  await page.getByRole("combobox", { name: "Γλώσσα" }).selectOption("en");
  await page.getByRole("heading", { level: 1, name: /Your research/ }).waitFor();
  assert.deepEqual(badAssets, [], "all brand/build assets load under /eyloai/");
  assert.deepEqual(errors, [], "no uncaught browser errors");
  console.log(
    "PASS: production Pages company landing; day/night/system themes, persistence, preserved preferences and blocked-storage fallback; public/company/contact/plans/discovery/researcher/auth routes at mobile320; landing layouts320/390/768/1024/1440; keyboard tabs/menu/FAQ/skip link; shared planned prices and no purchase controls; base-aware assets. No Auth submission, contact message or checkout.",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
