/**
 * Layout for the citation map: year runs left to right, citations run upwards
 * on a log scale. Papers that would cover each other are moved apart.
 */
export const MAP_LINKS = Object.freeze(['references', 'cited_by', 'related']);
const PAD = Object.freeze({ left: 46, right: 20, top: 22, bottom: 34 });
const GAP = 23;

const year = value => Number.isInteger(value) && value > 1500 && value < 2200 ? value : null;
const count = value => Number.isFinite(value) && value > 0 ? value : 0;

/** One entry per paper. A direct citation wins over "related". */
export function mapPapers(lists, seedId = '') {
  const found = new Map();
  for (const link of MAP_LINKS) for (const paper of lists?.[link]?.papers || []) {
    if (paper?.id && paper.id !== seedId && !found.has(paper.id)) found.set(paper.id, { paper, link });
  }
  return [...found.values()];
}

export function citationMapLayout({ seed, lists, width, height = 400 }) {
  const all = mapPapers(lists, seed?.id);
  const dated = all.filter(item => year(item.paper.year));
  const undated = all.length - dated.length;
  const seedYear = year(Number(seed?.year));
  const years = [...dated.map(item => item.paper.year), ...(seedYear ? [seedYear] : [])];
  if (!dated.length || !(width > 0)) return { nodes: [], seed: null, yearTicks: [], countTicks: [], undated };
  const first = Math.min(...years);
  const last = Math.max(...years);
  const top = Math.log10(1 + Math.max(10, count(seed?.citations), ...dated.map(item => count(item.paper.cited_by_count))));
  const right = width - PAD.right;
  const bottom = height - PAD.bottom;
  const xFor = value => first === last ? (PAD.left + right) / 2 : PAD.left + 12 + (value - first) / (last - first) * (right - PAD.left - 24);
  const yFor = value => bottom - 12 - Math.log10(1 + count(value)) / top * (bottom - PAD.top - 24);
  const placed = [];
  const free = (x, y) => x >= PAD.left + 8 && x <= right - 8 && y >= PAD.top && y <= bottom - 8
    && placed.every(point => (point.x - x) ** 2 + (point.y - y) ** 2 >= GAP ** 2);
  const place = (x, y) => {
    // Up and down first, so the year stays true for as long as there is room.
    for (const reach of [96, height]) for (let side = 0; side <= width; side += 8) for (const dx of side ? [side, -side] : [0])
      for (let step = 0; step <= reach; step += 6) for (const dy of step ? [-step, step] : [0])
        if (free(x + dx, y + dy)) { const point = { x: x + dx, y: y + dy }; placed.push(point); return point; }
    return null;
  };
  const seedPoint = seedYear ? place(xFor(seedYear), yFor(seed.citations)) : null;
  const nodes = [...dated]
    .sort((a, b) => count(b.paper.cited_by_count) - count(a.paper.cited_by_count) || (a.paper.id < b.paper.id ? -1 : 1))
    .flatMap(item => { const point = place(xFor(item.paper.year), yFor(item.paper.cited_by_count)); return point ? [{ ...item, ...point }] : []; });
  const steps = Math.max(1, Math.min(last - first, Math.floor((right - PAD.left) / 70)));
  const yearTicks = first === last ? [{ value: first, x: xFor(first) }]
    : [...new Set(Array.from({ length: steps + 1 }, (_, index) => Math.round(first + index * (last - first) / steps)))].map(value => ({ value, x: xFor(value) }));
  const countTicks = [0, 10, 100, 1000, 10000, 100000, 1000000].filter(value => Math.log10(1 + value) <= top).map(value => ({ value, y: yFor(value) }));
  return { nodes, seed: seedPoint, yearTicks, countTicks, undated, hidden: dated.length - nodes.length, bounds: { left: PAD.left, right, top: PAD.top, bottom } };
}
