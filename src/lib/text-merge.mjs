// Three-way merge by line, for two people editing the same document.
const MAX_CELLS = 4_000_000;

/**
 * Matching lines between two versions, as [indexInA, indexInB] pairs.
 * @param {string[]} a
 * @param {string[]} b
 * @returns {[number, number][]}
 */
function matches(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tailA = a.length, tailB = b.length;
  while (tailA > head && tailB > head && a[tailA - 1] === b[tailB - 1]) { tailA -= 1; tailB -= 1; }
  /** @type {[number, number][]} */
  const pairs = Array.from({ length: head }, (_, index) => [index, index]);
  const rows = tailA - head, columns = tailB - head;
  if (rows && columns && rows * columns <= MAX_CELLS) {
    const table = Array.from({ length: rows + 1 }, () => new Uint32Array(columns + 1));
    for (let i = rows - 1; i >= 0; i -= 1) for (let j = columns - 1; j >= 0; j -= 1) {
      table[i][j] = a[head + i] === b[head + j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
    for (let i = 0, j = 0; i < rows && j < columns;) {
      if (a[head + i] === b[head + j]) { pairs.push([head + i, head + j]); i += 1; j += 1; }
      else if (table[i + 1][j] >= table[i][j + 1]) i += 1; else j += 1;
    }
  }
  for (let index = 0; tailA + index < a.length; index += 1) pairs.push([tailA + index, tailB + index]);
  return pairs;
}

/**
 * Combine two edits of the same starting text. Where both changed the same
 * lines, both versions are kept, mine first, and `conflicts` counts them:
 * nobody's words are ever dropped.
 */
export function mergeText(base, mine, theirs) {
  if (mine === theirs || theirs === base) return { text: mine, conflicts: 0 };
  if (mine === base) return { text: theirs, conflicts: 0 };
  const [o, a, b] = [base, mine, theirs].map(value => value.split('\n'));
  const inMine = new Map(matches(o, a)), inTheirs = new Map(matches(o, b));
  const output = [];
  let conflicts = 0, i = 0, j = 0, k = 0;
  const same = (x, y) => x.length === y.length && x.every((line, index) => line === y[index]);
  const settle = (nextO, nextA, nextB) => {
    const original = o.slice(i, nextO), left = a.slice(j, nextA), right = b.slice(k, nextB);
    if (same(left, original)) output.push(...right);
    else if (same(right, original) || same(left, right)) output.push(...left);
    else if (!original.length || !left.length || !right.length) {
      // Two insertions in one place, or an edit against a deletion: keep what was written.
      output.push(...left, ...right);
      if (original.length) conflicts += 1;
    } else { output.push(...left, ...right); conflicts += 1; }
  };
  for (let line = 0; line < o.length; line += 1) {
    const left = inMine.get(line), right = inTheirs.get(line);
    if (left === undefined || right === undefined) continue;
    settle(line, left, right);
    output.push(o[line]);
    i = line + 1; j = left + 1; k = right + 1;
  }
  settle(o.length, a.length, b.length);
  return { text: output.join('\n'), conflicts };
}

/** Where a cursor belongs after the text around it changed. */
export function moveCursor(before, after, position) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head += 1;
  if (position <= head) return position;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  return position >= before.length - tail ? after.length - (before.length - position) : Math.min(position, after.length - tail);
}
