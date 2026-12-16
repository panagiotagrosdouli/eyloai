// Verify the identity of the top-level JATS article before accepting its body.
// A PMC identifier in a citation or related article is not proof of identity.
const direct = (node, name) => Array.from(node?.children || []).filter(child => child.localName === name);
const canonicalPmcId = value => {
  const match = typeof value === 'string' && /^(?:PMC)?([1-9]\d*)$/i.exec(value.trim());
  return match ? `PMC${match[1]}` : '';
};

export function verifiedPmcArticleBody(doc, requestedId) {
  const expected = canonicalPmcId(requestedId);
  const articles = Array.from(doc.getElementsByTagName('article'));
  // Count every article local name, including namespace-prefixed siblings.
  // Retain the existing unprefixed primary-article contract.
  if (!expected || articles.length !== 1 || doc.getElementsByTagNameNS('*', 'article').length !== 1) throw new Error('Europe PMC article identity could not be verified.');
  const article = articles[0];
  const fronts = direct(article, 'front');
  const metas = direct(fronts[0], 'article-meta');
  if (fronts.length !== 1 || metas.length !== 1) throw new Error('Europe PMC article identity could not be verified.');
  const ids = direct(metas[0], 'article-id').filter(node => ['pmc', 'pmcid'].includes(node.getAttribute('pub-id-type')));
  if (!ids.length || ids.some(node => canonicalPmcId(node.textContent) !== expected)) {
    throw new Error('Europe PMC article identity could not be verified.');
  }
  const bodies = direct(article, 'body');
  const body = bodies.length === 1 ? bodies[0].textContent?.replace(/\s+/g, ' ').trim() : '';
  if (!body) throw new Error('No unambiguous article body was reported by Europe PMC.');
  return body;
}
