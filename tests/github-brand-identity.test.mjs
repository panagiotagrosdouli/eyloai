import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('GitHub README uses the founder-approved EYLO identity and self-contained SVGs', () => {
  assert.match(read('README.md'), /src="public\/brand\/eylo-identity-logo\.svg" alt="EYLO"/);
  const logo = read('public/brand/eylo-identity-logo.svg');
  const symbol = read('public/brand/eylo-identity-symbol.svg');
  for (const asset of [logo, symbol]) {
    assert.match(asset, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(asset, /<script|<foreignObject|<image|\bhref=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  }
  const panels = symbol.match(/<path fill="[^"]+" d="[^"]+"\/>/g);
  assert.equal(panels.length, 1);
  for (const panel of panels) assert.ok(logo.includes(panel));
  assert.match(logo, /fill-rule="evenodd"/);
  assert.match(read('README.md'), /src="public\/brand\/eyra-identity-light\.webp" alt="EYRA/);
  const eyra = readFileSync(new URL('../public/brand/eyra-identity-light.webp', import.meta.url));
  assert.equal(eyra.subarray(0,4).toString(), 'RIFF');
  assert.equal(eyra.subarray(8,12).toString(), 'WEBP');
  assert.equal(eyra.length, 4826);
});

test('shared runtime EYRA branding uses the selected white lockup and separate square orb', () => {
  const component = read('src/components/brand/BrandLogo.jsx');
  assert.match(component, /eyra: .*brand\/eyra-identity-light\.webp/);
  assert.match(component, /const EYRA_ORB = .*brand\/eyra-runtime-orb\.webp/);
  // A CSS background was cropped to its corner wherever a page theme set the
  // `background` shorthand on .bg-white (sign-in and registration).
  assert.match(component, /<img src=\{EYRA_ORB\}[^>]*object-contain/);
  assert.doesNotMatch(component, /backgroundImage/);
  assert.match(component, /object-contain/);
  assert.doesNotMatch(component, /eyra\.png|object-cover|bg-\[position:13%_50%\]/);
  assert.match(component, /aria-label=\{decorative \? undefined : 'EYRA'\}/);
  const orb = readFileSync(new URL('../public/brand/eyra-runtime-orb.webp', import.meta.url));
  assert.equal(orb.subarray(0,4).toString(), 'RIFF');
  assert.equal(orb.subarray(8,12).toString(), 'WEBP');
  assert.equal(orb.length, 2258);
});

test('all runtime source files use the selected EYRA branding, not the archived raster', () => {
  function check(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) check(file);
      else if (/\.(?:jsx?|tsx?|mjs|css)$/.test(entry.name)) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /brand\/eyra\.png\b/i, file.pathname);
      }
    }
  }
  check(new URL('../src/', import.meta.url));
  for (const path of ["src/components/eyra/EyraDailyBriefing.jsx","src/components/eyra/EyraDigitalTwin.jsx","src/components/eyra/WhileYouWereAway.jsx","src/components/discovery/DiscoveryResults.jsx","src/components/futureme/FutureMeDashboard.jsx","src/components/meetings/MeetingDetail.jsx","src/pages/OpportunityRadar.jsx","src/pages/Profile.jsx","src/pages/Projects.jsx"]) {
    const source = read(path);
    assert.match(source, /import \{ EyraOrb \} from '@\/components\/brand\/BrandLogo'/);
    assert.match(source, /<EyraOrb\s/);
  }
  const landing = read('src/pages/Landing.jsx');
  assert.match(landing, /brand\/eyra-identity-light\.webp/);
  assert.match(landing, /width="480"\s+height="162"\s+loading="lazy"\s+decoding="async"\s+className="h-auto max-h-none w-full object-contain"/);
  assert.match(read('src/lib/monitoring-service.js'), /icon: `\$\{import\.meta\.env\.BASE_URL\}brand\/eyra-runtime-orb\.webp`/);
});
