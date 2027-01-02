// Translates fixed interface text in place. Only text that exactly matches an
// English interface text is changed: what a person wrote, and what EYRA or a
// paper says, never leaves the device and is never sent to a translator.
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = 'script, style, noscript, textarea, code, pre, [translate="no"], .notranslate, [contenteditable]:not([contenteditable="false"])';
const PLACEHOLDER = /\{(\d+)\}/g;
const WORD = /[A-Za-z]{2,}/g;
// Only numbers, or a short name between real words, may fill a placeholder.
const QUANTITY = /^[\d\s.,:%/+–-]+$/;
const clean = text => text.replace(/\s+/g, ' ').trim();
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** @param {string[]} english @param {(string|0)[]} translated */
export function createTranslator(english, translated) {
  const exact = new Map();
  const patterns = new Map();
  english.forEach((source, index) => {
    const target = translated[index];
    if (!target || target === source) return;
    if (!/\{\d+\}/.test(source)) { exact.set(source, target); return; }
    const words = source.replace(PLACEHOLDER, ' ').match(WORD) || [];
    const anchor = words.sort((a, b) => b.length - a.length)[0];
    if (!anchor) return;
    const order = [];
    const expression = source.split(/(\{\d+\})/).map(part => {
      const match = /^\{(\d+)\}$/.exec(part);
      if (!match) return escape(part);
      order.push(match[1]);
      return '(.+?)';
    }).join('');
    const list = patterns.get(anchor) || [];
    list.push({ test: new RegExp(`^${expression}$`), order, target, weight: source.length, loose: words.length > 1, place: source.startsWith('Back to ') });
    patterns.set(anchor, list);
  });
  for (const list of patterns.values()) list.sort((a, b) => b.weight - a.weight);

  return text => {
    if (typeof text !== 'string') return text;
    const value = clean(text);
    if (!value) return text;
    let result = exact.get(value);
    if (result === undefined && value.length < 1000) {
      search: for (const word of new Set(value.match(WORD) || [])) {
        for (const { test, order, target, loose, place } of patterns.get(word) || []) {
          const found = test.exec(value);
          if (!found || found.slice(1).some(part => part.length > 120 || !(loose || place || QUANTITY.test(part)))) continue;
          // "Back to Projects" names a screen, so its name is interface text too.
          result = target.replace(PLACEHOLDER, (all, name) => {
            const part = found[order.indexOf(name) + 1] ?? all;
            return place ? exact.get(part) ?? part : part;
          });
          break search;
        }
      }
    }
    if (result === undefined) {
      // Lists such as "Paper, 2024, In a project" when every word is interface text.
      const parts = value.split(/(, | · )/);
      if (parts.length > 2 && parts.length < 10 && parts.every((part, index) => index % 2 || exact.has(part) || QUANTITY.test(part))
        && parts.some((part, index) => !(index % 2) && exact.has(part))) result = parts.map(part => exact.get(part) ?? part).join('');
    }
    if (result === undefined) return text;
    return (/^\s*/.exec(text)?.[0] || '') + result + (/\s*$/.exec(text)?.[0] || '');
  };
}

/** Keeps a document translated while the app changes it. Returns a function that restores English. */
export function translateDocument(document, translate) {
  const window = document.defaultView;
  const texts = new Map();
  const attributes = new Map();

  const changeText = node => {
    const known = texts.get(node);
    if (known && known.shown === node.nodeValue) return;
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) return;
    const source = node.nodeValue;
    const shown = translate(source);
    if (shown === source) { texts.delete(node); return; }
    // An option without its own value submits its text, so keep the English one.
    if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', clean(parent.textContent));
    texts.set(node, { source, shown });
    node.nodeValue = shown;
  };
  const changeAttribute = (element, name) => {
    const source = element.getAttribute(name);
    if (!source) return;
    const known = attributes.get(element) || {};
    if (known[name]?.shown === source) return;
    if (element.closest('[translate="no"], .notranslate')) return;
    const shown = translate(source);
    if (shown === source) return;
    attributes.set(element, { ...known, [name]: { source, shown } });
    element.setAttribute(name, shown);
  };
  const change = root => {
    if (root.nodeType === 3) { changeText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const walker = document.createTreeWalker(root, 5);
    for (let node = root.nodeType === 9 ? walker.nextNode() : root; node; node = walker.nextNode()) {
      if (node.nodeType === 3) changeText(node);
      else for (const name of ATTRIBUTES) if (node.hasAttribute(name)) changeAttribute(node, name);
    }
  };
  const forget = root => {
    if (root.nodeType === 3) { texts.delete(root); return; }
    if (root.nodeType !== 1 || root.isConnected) return;
    attributes.delete(root);
    const walker = document.createTreeWalker(root, 5);
    while (walker.nextNode()) { texts.delete(walker.currentNode); attributes.delete(walker.currentNode); }
  };

  const observer = new window.MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') changeText(record.target);
      else if (record.type === 'attributes') changeAttribute(record.target, record.attributeName);
      else {
        record.addedNodes.forEach(change);
        record.removedNodes.forEach(node => { if (!node.isConnected) forget(node); });
      }
    }
  });
  change(document);
  observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });

  return () => {
    observer.disconnect();
    for (const [node, { source, shown }] of texts) if (node.nodeValue === shown) node.nodeValue = source;
    for (const [element, changed] of attributes) for (const [name, { source, shown }] of Object.entries(changed)) {
      if (element.getAttribute(name) === shown) element.setAttribute(name, source);
    }
  };
}
