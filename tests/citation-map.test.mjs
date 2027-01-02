import assert from 'node:assert/strict';
import { test } from 'node:test';
import { citationMapLayout, mapPapers } from '../src/lib/citation-map.mjs';
import { CITATION_COPY } from '../src/lib/citation-copy.mjs';

const paper = (id, year, cited_by_count) => ({ id, title: id, year, cited_by_count });
const list = papers => ({ papers, total: papers.length });
const crowd = (prefix, year) => Array.from({ length: 20 }, (_, index) => paper(`${prefix}${index}`, year + index % 3, 40 + index));

test('a paper in two lists is drawn once, as a direct citation, and the seed is not repeated', () => {
  const lists = { references: list([paper('a', 2001, 5)]), cited_by: list([paper('b', 2020, 5), paper('seed', 2010, 5)]), related: list([paper('a', 2001, 5), paper('c', 2011, 5)]) };
  assert.deepEqual(mapPapers(lists, 'seed').map(item => [item.paper.id, item.link]), [['a', 'references'], ['b', 'cited_by'], ['c', 'related']]);
});

test('sixty papers from the same years stay inside the map and apart on phone and desktop', () => {
  const lists = { references: list(crowd('r', 2008)), cited_by: list(crowd('c', 2012)), related: list(crowd('s', 2010)) };
  for (const width of [280, 320, 700]) {
    const layout = citationMapLayout({ seed: { id: 'seed', year: 2010, citations: 90 }, lists, width });
    assert.equal(layout.nodes.length, 60);
    const points = [layout.seed, ...layout.nodes];
    points.forEach((one, index) => {
      assert.ok(one.x >= layout.bounds.left && one.x <= layout.bounds.right && one.y >= layout.bounds.top && one.y <= layout.bounds.bottom);
      for (const other of points.slice(index + 1)) assert.ok(Math.hypot(one.x - other.x, one.y - other.y) >= 22.99);
    });
  }
});

test('later papers sit to the right and more cited papers sit higher', () => {
  const { nodes } = citationMapLayout({ seed: null, lists: { references: list([paper('old', 1990, 5), paper('new', 2020, 5000)]) }, width: 600 });
  const [old, recent] = ['old', 'new'].map(id => nodes.find(node => node.paper.id === id));
  assert.ok(recent.x > old.x && recent.y < old.y);
});

test('papers without a year are counted, never given an invented position', () => {
  const layout = citationMapLayout({ seed: { id: 's', year: null, citations: 0 }, lists: { related: list([paper('a', null, 3), paper('b', 2000, 3)]) }, width: 400 });
  assert.deepEqual([layout.nodes.length, layout.undated, layout.seed], [1, 1, null]);
  assert.deepEqual(citationMapLayout({ seed: null, lists: {}, width: 400 }).nodes, []);
});

test('Greek and English have the same words', () => {
  assert.deepEqual(Object.keys(CITATION_COPY.el).sort(), Object.keys(CITATION_COPY.en).sort());
});
