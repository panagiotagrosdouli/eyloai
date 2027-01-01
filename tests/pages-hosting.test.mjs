import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('GitHub Pages builds from Vite output and verifies deployed release', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  assert.match(workflow, /EYLO_GITHUB_PAGES: 'true'/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /upload-pages-artifact@v5/);
  assert.match(workflow, /path: dist/);
  assert.match(workflow, /actions\/deploy-pages@v5/);
  assert.match(workflow, /release\.git_commit !== process\.env\.GITHUB_SHA/);
});

test('Pages deploy credentials are limited to the deployment job', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  const workflowPermissions = workflow.match(/^permissions:\n((?:  [\w-]+: \w+\n)+)/m)?.[1];
  assert.equal(workflowPermissions, '  contents: read\n');
  assert.match(workflow, /      - uses: actions\/checkout@v4\n        with:\n          persist-credentials: false/);
  assert.match(workflow, /  deploy:\n    needs: build\n    runs-on: ubuntu-latest\n    permissions:\n      pages: write\n      id-token: write/);
});

test('Client router and brand assets respect /eyloai/ project hosting', () => {
  assert.match(read('vite.config.js'), /base: process\.env\.EYLO_GITHUB_PAGES/);
  assert.match(read('src/App.jsx'), /Router basename=/);
  const brand = read('src/components/brand/BrandLogo.jsx');
  assert.match(brand, /import\.meta\.env\.BASE_URL/);
  assert.match(brand, /brand\/eylo-light\.svg/);
  assert.match(brand, /import\.meta\.env\.BASE_URL\}brand\/eyra-identity-light\.webp/);
  assert.match(brand, /import\.meta\.env\.BASE_URL\}brand\/eyra-runtime-orb\.webp/);
  // Selected logos resolve through Vite's base URL on GitHub Pages and Vercel.
  assert.match(read('src/pages/Landing.jsx'), /import\.meta\.env\.BASE_URL/);
});

test('Pages publication stays separate from the canonical Vercel production smoke gate', () => {
  const vite = read('vite.config.js');
  assert.match(vite, /eylo-github-pages-canonical/);
  assert.match(vite, /https:\/\/panagiotagrosdouli\.github\.io\/eyloai\//);
  const pages = read('.github/workflows/deploy-pages.yml');
  assert.doesNotMatch(pages, /eyloai\.vercel\.app/);
  const smoke = read('.github/workflows/public-production-smoke.yml');
  assert.match(smoke, /push:\s*\n\s*branches:\s*\n\s*- main/);
  assert.match(smoke, /EYLO_SMOKE_URL:[^\n]*eyloai\.vercel\.app/);
  assert.match(smoke, /verify-hosted-release\.mjs/);
});

test('Public research discovery remains discipline-neutral', () => {
  const landing = read('src/pages/Landing.jsx');
  const discover = read('src/pages/PublicDiscovery.jsx');
  for (const content of [landing, discover]) {
    assert.doesNotMatch(content, /Visual[- ]inertial|ORB-SLAM|autonomous vehicles/i);
  }
  assert.match(landing, /Your research,/);
  assert.match(landing, /all in one place/);
  assert.match(landing, /Find papers\. Connect ideas\. Move research forward\./);
  assert.match(read('src/components/marketing/ProductEcosystem.jsx'), /title: "Researchers"[^\n]*path: "\/academics"/);
  assert.match(landing, /to="\/careers"/);
  assert.match(landing, /to="\/discover"/);
  // The landing form delegates to the canonical discovery route; it must not
  // implement a separate search backend or introduce a discipline-specific default.
  assert.match(landing, /role="search"/);
  assert.match(landing, /type="search"/);
  assert.match(landing, /researchQuery\.trim\(\)/);
  assert.match(landing, /if \(q\) navigate\("\/discover\?q=" \+ encodeURIComponent\(q\)\)/);
  assert.match(discover, /params\.get\('q'\)/);
  assert.match(discover, /searchAllPapersWithStatus\(initialQuery,/);
  assert.doesNotMatch(landing, /searchOpenAlexWorks/);
});

test('Corporate sections are separate routes from public EYLO AI discovery', () => {
  const app = read('src/App.jsx');
  const landing = read('src/pages/Landing.jsx');
  const company = read('src/pages/CompanyPage.jsx');
  assert.match(app, /path="\/company"/);
  assert.match(app, /path="\/company\/:section"/);
  assert.match(app, /path="\/discover"/);
  for (const segment of ['what-we-do', 'vision', 'careers']) {
    assert.ok(landing.includes('/company/' + segment));
    assert.ok(company.includes(segment));
  }
  assert.match(company, /Enter EYLO AI/);
});

test('Pages deploy uses the public Supabase configuration without empty GitHub Secret overrides', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  assert.match(workflow, /verify-pages-auth-env\.mjs/);
  assert.doesNotMatch(workflow, /VITE_SUPABASE_URL:\s*\$\{\{ secrets\./);
  assert.doesNotMatch(workflow, /VITE_SUPABASE_ANON_KEY:\s*\$\{\{ secrets\./);
});

test('Static Pages discovery does not call missing same-origin server functions', () => {
  const discovery = read('src/lib/eyra-api.js');
  assert.match(discovery, /staticPagesHost = import\.meta\.env\?\.BASE_URL === '\/eyloai\/'/);
  assert.match(discovery, /!staticPagesHost/);
  assert.match(discovery, /return fetchWithTimeout\(directUrl, options\)/);
});


test('GitHub Pages routes API calls through the production Vercel backend', () => {
  const apiUrl = read('src/lib/api-url.js');
  assert.match(apiUrl, /import\.meta\.env\?\.BASE_URL === GITHUB_PAGES_BASE/);
  assert.match(apiUrl, /import\.meta\.env\?\.BASE_URL === GITHUB_PAGES_BASE/);
  for (const path of [
    'src/lib/capabilities.js',
    'src/lib/protected-api.js',
    'src/lib/billing.js',
    'src/lib/careers-api.js',
    'src/pages/Contact.jsx',
    'src/lib/researchClient.js',
    'src/components/meetings/MeetingRoom.jsx',
    'src/pages/Meetings.jsx',
    'src/pages/AccountDeletion.jsx',
    'src/components/products/PersonalTools.jsx',
    'src/components/monitoring/WatchlistManager.jsx',
  ]) assert.match(read(path), /apiUrl\(/);
  for (const path of [
    'src/components/meetings/MeetingRoom.jsx',
    'src/pages/Meetings.jsx',
    'src/pages/AccountDeletion.jsx',
    'src/lib/researchClient.js',
    'src/components/products/PersonalTools.jsx',
  ]) assert.doesNotMatch(read(path), /fetch\((['"])\/api/);
  const cors = read('src/lib/api-cors.mjs');
  assert.match(cors, /https:\/\/panagiotagrosdouli\.github\.io/);
  assert.doesNotMatch(cors, /Access-Control-Allow-Credentials/);
});

test('Account and recovery links preserve GitHub Pages routing base', () => {
  for (const path of ['src/pages/Login.jsx', 'src/pages/Register.jsx', 'src/pages/ForgotPassword.jsx']) {
    const source = read(path);
    assert.match(source, /import\.meta\.env\.BASE_URL/);
  }
  assert.match(read('src/pages/Register.jsx'), /navigate\(destination, \{ replace: true \}\)/);
});

test('Public professor finder is accessible without authentication and does not fabricate bookings', () => {
  const app = read('src/App.jsx');
  const finder = read('src/pages/PublicResearchers.jsx');
  const discovery = read('src/pages/PublicDiscovery.jsx');
  assert.ok(app.includes('path="/find-researchers"'));
  assert.ok(discovery.includes('to="/find-researchers"'));
  assert.ok(finder.includes('searchOpenAlexAuthors'));
  assert.ok(finder.includes('searchResearchPeopleByPublications'));
  assert.ok(finder.includes('Prepare inquiry'));
  assert.ok(finder.includes('A meeting is confirmed only when the researcher agrees'));
});

test('Supabase email redirects are documented for the GitHub Pages project path', () => {
  const guide = read('docs/GITHUB_PAGES_AUTH_CONFIGURATION.md');
  assert.ok(guide.includes('github.io/eyloai/auth/callback'));
  assert.ok(guide.includes('github.io/eyloai/reset-password'));
  assert.ok(guide.includes('Authentication'));
  const callback = read('src/pages/AuthCallback.jsx');
  assert.ok(callback.includes('window.history.replaceState'));
  assert.ok(callback.includes('destination.slice(1)'));
});

test('Public researcher outreach never claims mail app opening sends a message', () => {
  const finder = read('src/pages/PublicResearchers.jsx');
  assert.ok(finder.includes('mailto:'));
  assert.ok(finder.includes('institutionalEmail'));
  assert.ok(finder.includes("writeDiscoveryBrowserList(scope, 'outreach'"));
  assert.ok(finder.includes("readDiscoveryBrowserList(scope, 'outreach'"));
  assert.ok(finder.includes("draftState.scopeKey === scopeKey"));
  assert.ok(!finder.includes('eylo-outreach-drafts-v1'));
  assert.ok(finder.includes('Opening your email app does not send the message'));
  assert.ok(finder.includes('A meeting is confirmed only when the researcher agrees'));
  assert.ok(finder.includes('Browser storage'));
});


test('Pages manual and automatic publication fail closed before artifact creation', () => {
  const workflow = read('.github/workflows/deploy-pages.yml');
  const build = workflow.split('  build:\n')[1].split('  deploy:\n')[0];
  const ordered = ['test "$GITHUB_REF" = "refs/heads/main"', 'uses: actions/checkout@v4',
    'run: npm ci --no-audit --no-fund', 'run: npm run typecheck', 'run: npm run lint',
    'run: npm test', 'run: npm run build', 'uses: actions/upload-pages-artifact@v5'];
  for (let i=0;i<ordered.length;i++) {
    assert.ok(build.includes(ordered[i]), ordered[i]);
    if(i>0) assert.ok(build.indexOf(ordered[i-1])<build.indexOf(ordered[i]), ordered[i]);
  }
  assert.match(build, /^    permissions:\n      contents: read\n      pages: read\n    runs-on:/);
  assert.doesNotMatch(build,/continue-on-error|if: always\(\)|\|\| true/);
  assert.match(workflow,/  deploy:\n    needs: build/);
});
