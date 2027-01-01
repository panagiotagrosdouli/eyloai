import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('watchlist UI distinguishes automatic daily checks from on-demand checks', () => {
  const manager = read('src/components/monitoring/WatchlistManager.jsx');
  const feed = read('src/components/monitoring/LiveIntelligenceFeed.jsx');
  assert.match(manager, /Automatic monitoring checks active watchlists daily/);
  assert.match(manager, /Automatic daily checks are not configured/);
  assert.match(manager, /external research and funding sources/);
  assert.doesNotMatch(feed, /manual watchlist checks/);
  assert.match(feed, /automatic daily and on-demand watchlist checks/);
  assert.match(feed, /external research and funding sources/);
});
