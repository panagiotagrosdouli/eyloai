// Collects the fixed English interface text, so each language catalog can be
// checked against what the screens really say. User data is never read.
import fs from 'node:fs';
import path from 'node:path';
import * as espree from 'espree';

const ROOT = path.resolve(import.meta.dirname, '..', 'src');
const ATTRIBUTES = new Set(['placeholder', 'title', 'aria-label', 'alt', 'label', 'subtitle', 'description', 'desc', 'hint', 'action', 'caption', 'eyebrow', 'heading', 'text', 'message', 'emptyText', 'helper', 'tooltip', 'body', 'note', 'detail', 'summary', 'badge', 'kicker', 'name', 'legend', 'confirmLabel', 'cancelLabel']);
const SKIP_CALLS = /^(import|require|fetch|querySelector|querySelectorAll|getElementById|addEventListener|removeEventListener|getItem|setItem|removeItem|from|select|eq|rpc|matchMedia|createElement|startsWith|endsWith|includes|split|replace|replaceAll|match|test|matchAll|get|set|has|append|navigate|apiUrl|cn|clsx|lazy|trackEvent|log|warn|debug|toLocaleDateString|DateTimeFormat|NumberFormat|createObjectURL|Blob|RegExp|setAttribute|dispatchEvent|CustomEvent|Event|invoke|order|landingCopy)$/;

export const normalize = text => text.replace(/\s+/g, ' ').trim();

/** Text a reader would see: words, not identifiers, paths, classes or codes. */
export function isReadable(text) {
  const value = normalize(text);
  if (value.length < 2 || value.length > 900 || !/[A-Za-z]{2}/.test(value)) return false;
  if (/^(\*\*|\||https?:|\/|\.|#|@|data:|blob:|--|var\()/.test(value) || /[{}<>]|=>|\$\{|;$/.test(value.replace(/\{\d+\}/g, ''))) return false;
  const bare = value.replace(/\{\d+\}/g, '').trim();
  if (!/[A-Za-z]{2}/.test(bare)) return false;
  if (!/\s/.test(bare)) return /^[A-Z][a-z]+([-’'][A-Za-z]+)?[….:?!]?$/.test(bare);
  if (/(^|\s)(flex|grid|px-\d|py-\d|p-\d|mt-\d|mb-\d|gap-\d|text-(xs|sm|lg|xl)|rounded|border-|bg-|hover:|sm:|md:|lg:|w-\d|h-\d|min-h|max-w|items-|justify-)/.test(bare)) return false;
  if (/^[a-z0-9_]+(,\s?[a-z0-9_]+)+$/.test(bare) || /^[a-z]+([A-Z][a-z]+)+\b/.test(bare) || /[A-Za-z]_[A-Za-z]/.test(bare)) return false;
  return true;
}

const TRANSPARENT = new Set(['JSXExpressionContainer', 'ConditionalExpression', 'LogicalExpression', 'TemplateLiteral']);

function attributeContext(parents) {
  for (let index = parents.length - 1; index >= 0 && parents.length - index < 7; index -= 1) {
    if (parents[index].type === 'JSXAttribute') return parents[index].name.type === 'JSXNamespacedName' ? 'data' : parents[index].name.name;
    if (!TRANSPARENT.has(parents[index].type)) return null;
  }
  return null;
}

function callName(node, parent) {
  if (!parent || !['CallExpression', 'NewExpression'].includes(parent.type) || !parent.arguments.includes(node)) return null;
  const callee = parent.callee;
  return callee.type === 'MemberExpression' ? callee.property.name || '' : callee.name || '';
}

const ENTITIES = { nbsp: ' ', amp: '&', apos: "'", '#39': "'", quot: '"', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', hellip: '…', mdash: '—', ndash: '–', larr: '←', rarr: '→' };

export function extractFrom(file, source) {
  const found = new Set();
  const add = text => { if (isReadable(text)) found.add(normalize(text)); };
  // Text written directly in the page is always shown, even one lowercase word.
  const addShown = text => { const value = normalize(text); if (/[A-Za-z]{2}/.test(value) && !/^(px|ms|kg|cm|vs|DOI|CSV|PDF|JSON)$/.test(value)) found.add(value); };
  const literal = (node, text, parents) => {
    const parent = parents.at(-1);
    const attribute = attributeContext(parents);
    const call = callName(node, parent);
    const isKey = parent?.type === 'Property' && parent.key === node && !parent.computed;
    const compared = parent?.type === 'BinaryExpression' && parent.operator !== '+';
    if (isKey || compared || (attribute && !ATTRIBUTES.has(attribute)) || (call && SKIP_CALLS.test(call))) return;
    add(text);
  };
  const visit = (node, parents) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration') return;
    if (node.type === 'JSXText') addShown(node.raw.replace(/&(#?\w+);/g, (all, name) => ENTITIES[name] ?? all));
    else if (node.type === 'Literal' && typeof node.value === 'string') literal(node, node.value, parents);
    else if (node.type === 'TemplateLiteral') {
      const text = node.quasis.map((part, index) => part.value.cooked + (index < node.expressions.length ? `{${index}}` : '')).join('');
      if (!node.expressions.length || /\s/.test(text.trim())) literal(node, text, parents);
    }
    const next = [...parents, node];
    for (const key of Object.keys(node)) {
      if (key === 'parent' || (node.type === 'TemplateLiteral' && key === 'quasis')) continue;
      const value = node[key];
      if (Array.isArray(value)) value.forEach(child => visit(child, next));
      else if (value && typeof value === 'object' && typeof value.type === 'string') visit(value, next);
    }
  };
  visit(espree.parse(source, { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } }), []);
  return found;
}

// Developer-only data: status ledgers and exported Markdown are not screens.
const NOT_SCREENS = /readiness|release-|deployment-probe|landing-copy|interface-locale|app-copy|ui-translate|public-navigation-messages|master-development-roadmap/;

function resolveImport(from, specifier) {
  const base = specifier.startsWith('@/') ? path.join(ROOT, specifier.slice(2)) : specifier.startsWith('.') ? path.resolve(path.dirname(from), specifier) : null;
  if (!base) return null;
  return [base, `${base}.jsx`, `${base}.js`, `${base}.mjs`, path.join(base, 'index.js'), path.join(base, 'index.jsx')]
    .find(file => /\.(jsx?|mjs)$/.test(file) && fs.existsSync(file) && fs.statSync(file).isFile()) || null;
}

/** Every module the running app can load, starting from its entry file. */
export function appModules(entry = path.join(ROOT, 'main.jsx')) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, specifier] of fs.readFileSync(file, 'utf8').matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      const next = resolveImport(file, specifier);
      if (next) queue.push(next);
    }
  }
  return [...seen].sort();
}

export function extractAll() {
  const all = new Map();
  for (const file of appModules()) {
    if (NOT_SCREENS.test(file)) continue;
    for (const text of extractFrom(file, fs.readFileSync(file, 'utf8'))) if (!all.has(text)) all.set(text, path.relative(ROOT, file));
  }
  return all;
}

if (process.argv[1] === import.meta.filename) {
  const all = extractAll();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], `${JSON.stringify(Object.fromEntries([...all].sort()), null, 1)}\n`);
  console.log(`${all.size} interface texts`);
}
