import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function tokens(selector) {
  const block = css.split(selector + ' {').at(-1)?.split('}')[0] || '';
  assert.ok(css.includes(selector + ' {'), 'Missing selector: ' + selector);
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(\d+ \d+% \d+%);/g)].map(m => [m[1], m[2]]));
}
function luminance(hsl) {
  const [h, s, l] = hsl.split(' ').map(parseFloat);
  const a = s / 100 * Math.min(l / 100, 1 - l / 100);
  const channel = n => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  };
  return .2126 * channel(0) + .7152 * channel(8) + .0722 * channel(4);
}
function ratio(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (values[1] + .05) / (values[0] + .05);
}
test('ordinary Home muted text reaches 4.5:1 on its semantic surfaces', () => {
  for (const selector of ['.eylo-home,\n.eylo-home-layout', ':root.dark .eylo-home,\n:root.dark .eylo-home-layout']) {
    const t = tokens(selector);
    for (const surface of ['card', 'background', 'secondary']) {
      assert.ok(ratio(t['muted-foreground'], t[surface]) >= 4.5, selector + ' / ' + surface);
    }
  }
});
test('high contrast overrides explicitly match both theme roots and nested Home scopes', () => {
  for (const theme of ['light', 'dark']) {
    const selector = ':root.' + theme + '.a11y-high-contrast';
    const high = tokens(selector + ',\n' + selector + ' :is(.eylo-home, .eylo-home-layout)');
    const regular = tokens(':root.' + theme);
    const home = tokens(theme === 'light' ? '.eylo-home,\n.eylo-home-layout' : ':root.dark .eylo-home,\n:root.dark .eylo-home-layout');
    for (const t of [regular, home]) {
      for (const surface of ['card', 'background', 'secondary']) {
        assert.ok(ratio(high['muted-foreground'], t[surface]) >= 4.5);
        assert.ok(ratio(high.border, t[surface]) >= 3);
        assert.ok(ratio(high.input, t[surface]) >= 3);
      }
    }
  }
});
