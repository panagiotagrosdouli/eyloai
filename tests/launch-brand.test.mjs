import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public favicon reuses the established EYLO mark and supports the build base path', () => {
  const html = read('index.html');
  const icon = read('public/brand/eylo-mark.svg');
  const logo = read('public/brand/eylo-light.svg');
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="%BASE_URL%brand\/eylo-mark\.svg"/);
  assert.doesNotMatch(html, /rel="icon"[^\n]*data:/);
  const official = read('public/brand/eylo-identity-symbol.svg');
  const appIcon = read('public/brand/eylo-app-icon.svg');
  const darkLogo = read('public/brand/eylo-dark.svg');
  const panels = official.match(/<path fill="[^"]+" d="[^"]+"\/>/g);
  assert.equal(panels.length, 6);
  for (const panel of panels) {
    for (const asset of [icon, logo, appIcon]) assert.ok(asset.includes(panel));
    assert.ok(darkLogo.includes(panel.match(/d="[^"]+"/)[0]));
  }
  assert.match(icon, /viewBox="144 144 512 512"/);
  assert.match(icon, /fill="#ffffff"/);
  assert.match(darkLogo, /fill="#e9f2fb" fill-rule="evenodd"/);
  for (const asset of [logo, darkLogo]) {
    assert.doesNotMatch(asset, /<rect|<image|<script|<foreignObject|\bhref=/i);
  }
  assert.match(read('src/components/brand/BrandLogo.jsx'), /brand\/eylo-light\.svg/);
  assert.match(read('src/index.css'), /\.company-brand\s*\{\s*content: url\("[^"]*eylo-dark\.svg"\)/);
  assert.match(read('src/pages/landing.css'), /\.company-brand\s*\{\s*content: url\("[^"]*eylo-dark\.svg"\)/);
  assert.doesNotMatch(icon, /<image|<script|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
});

test('public landing does not obscure first-time research discovery with an appearance overlay', () => {
  const landing = read('src/pages/Landing.jsx');
  assert.doesNotMatch(landing, /AppearanceChoice/);
  assert.match(landing, /<ThemeToggle\s*\/>/);
  assert.match(landing, /<form[^>]*role="search"/);
  assert.match(landing, /Discover research with original sources, think with EYRA/);
});
