import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PUBLIC_SEO_ROUTES, publicSitemap, canonicalPublicUrl, PAGES_SITE, VERCEL_SITE } from '../src/lib/public-seo.mjs';
import { writePublicDiscoveryAssets, publicPageHtml } from '../scripts/public-discovery-assets.mjs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('only explicit public destinations are indexed; aliases and private/auth paths are excluded', () => {
  assert.equal(PUBLIC_SEO_ROUTES.length, 11);
  const routes = PUBLIC_SEO_ROUTES.map(([p]) => p);
  assert.equal(new Set(routes).size, routes.length);
  const app = read('src/App.jsx');
  for (const p of routes) {
    assert.ok(app.includes('path="' + (p.startsWith('/company/') ? '/company/:section' : p) + '"'));
    assert.doesNotMatch(p, /\/(login|register|api|home|projects|library|search)(\/|$)|[?#]/);
  }
  assert.equal(publicSitemap(), read('public/sitemap.xml'));
  assert.doesNotMatch(publicSitemap(true), /eyloai\.vercel\.app/);
});

test('both hosting targets generate actual public route shells with matching canonical, titles and robots', t => {
  for (const pages of [false, true]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eylo-public-seo-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const html = pages ? read('index.html').replaceAll(VERCEL_SITE, PAGES_SITE) : read('index.html');
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    fs.writeFileSync(path.join(dir, 'robots.txt'), read('public/robots.txt'));
    writePublicDiscoveryAssets(dir, pages);
    assert.equal(fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8'), publicSitemap(pages));
    const robots = fs.readFileSync(path.join(dir, 'robots.txt'), 'utf8');
    assert.ok(robots.includes('Sitemap: ' + (pages ? PAGES_SITE : VERCEL_SITE) + 'sitemap.xml'));
    assert.ok(robots.includes('Disallow: ' + (pages ? '/eyloai' : '') + '/projects'));
    for (const route of PUBLIC_SEO_ROUTES.slice(1)) {
      const body = fs.readFileSync(path.join(dir, route[0].slice(1), 'index.html'), 'utf8');
      const canonical = canonicalPublicUrl(route[0], pages);
      assert.ok(body.includes('<title>' + route[1].replaceAll('&', '&amp;') + '</title>'));
      assert.ok(body.includes('rel="canonical" href="' + canonical + '"'));
      assert.ok(body.includes('property="og:url" content="' + canonical + '"'));
      assert.ok(body.includes('<div id="root"></div>'));
    }
    assert.equal(fs.existsSync(path.join(dir, 'login', 'index.html')), false);
  }
  assert.throws(() => publicPageHtml('<html></html>', PUBLIC_SEO_ROUTES[1]), /missing or ambiguous/);
});

test('Vercel keeps exact public shell rewrites ahead of the generic SPA fallback', () => {
  const config = JSON.parse(read('vercel.json'));
  assert.equal(config.rewrites.at(-1).destination, '/index.html');
  for (const [route] of PUBLIC_SEO_ROUTES.slice(1)) {
    assert.equal(config.rewrites.find(r => r.source === route)?.destination, route + '/index.html');
  }
  assert.ok(config.rewrites.some(r => r.source === '/api/capabilities'));
});
