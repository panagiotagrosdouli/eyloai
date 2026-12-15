import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_SEO_ROUTES, canonicalPublicUrl, publicSitemap, PAGES_SITE, VERCEL_SITE } from '../src/lib/public-seo.mjs';

const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function replaceOne(html, pattern, replacement) {
  if ([...html.matchAll(new RegExp(pattern.source, 'g'))].length !== 1) {
    throw new Error('Public metadata template is missing or ambiguous: ' + pattern.source);
  }
  return html.replace(pattern, () => replacement);
}

export function publicPageHtml(html, route, githubPages = false) {
  const [pathname, title, description] = route;
  const url = canonicalPublicUrl(pathname, githubPages);
  const fields = [
    [/<title>[^<]*<\/title>/, '<title>' + escape(title) + '</title>'],
    [/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/, '<meta name="description" content="' + escape(description) + '" />'],
    [/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, '<link rel="canonical" href="' + escape(url) + '" />'],
    [/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/, '<meta property="og:title" content="' + escape(title) + '" />'],
    [/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/, '<meta property="og:description" content="' + escape(description) + '" />'],
    [/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/, '<meta property="og:url" content="' + escape(url) + '" />'],
    [/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/, '<meta name="twitter:title" content="' + escape(title) + '" />'],
    [/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/, '<meta name="twitter:description" content="' + escape(description) + '" />'],
  ];
  for (const [pattern, value] of fields) html = replaceOne(html, pattern, value);
  return html;
}

export function publicRobots(template, githubPages = false) {
  const base = githubPages ? PAGES_SITE : VERCEL_SITE;
  // A Pages project robots file is useful as a published policy, but crawlers
  // consult the origin-root robots.txt; this file is not an access boundary.
  return template.replace(/^Sitemap: .*$/m, 'Sitemap: ' + new URL('sitemap.xml', base).href)
    .replace(/^Disallow: (\/[^\r\n]*)$/gm, (_, route) => 'Disallow: ' + (githubPages ? '/eyloai' : '') + route);
}

export function writePublicDiscoveryAssets(outDir, githubPages = false) {
  const index = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
  for (const route of PUBLIC_SEO_ROUTES) {
    if (route[0] === '/') continue;
    const directory = path.join(outDir, route[0].slice(1));
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'index.html'), publicPageHtml(index, route, githubPages));
  }
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), publicSitemap(githubPages));
  const robotsFile = path.join(outDir, 'robots.txt');
  fs.writeFileSync(robotsFile, publicRobots(fs.readFileSync(robotsFile, 'utf8'), githubPages));
}

export function publicDiscoveryPlugin(githubPages = false) {
  return {
    name: 'eylo-public-discovery-assets',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) throw new Error('Public route metadata requires a build output directory');
      writePublicDiscoveryAssets(options.dir, githubPages);
    },
  };
}
