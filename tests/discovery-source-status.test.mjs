import test from 'node:test';
import assert from 'node:assert/strict';

import {
  countAvailablePaperIndexes, enoughPaperIndexes,
  formatUnavailableSource,
  formatRetrievalWarning,
  httpStatusFromError,
  PAPER_INDEX_SOURCE_IDS,
} from '../src/lib/discovery-source-status.js';

test('paper-index availability excludes researcher and institution endpoints', () => {
  const sources = [
    { id: 'openalex', status: 'available' },
    { id: 'arxiv', status: 'available' },
    { id: 'europe_pmc', status: 'unavailable' },
    { id: 'crossref', status: 'available' },
    { id: 'semantic_scholar', status: 'unavailable' },
    { id: 'researchers', status: 'available' },
    { id: 'institutions', status: 'available' },
  ];

  assert.equal(PAPER_INDEX_SOURCE_IDS.length, 5);
  assert.equal(countAvailablePaperIndexes(sources), 3);
});

test('paper-index availability fails closed for missing or aggregate-only status', () => {
  assert.equal(countAvailablePaperIndexes([]), 0);
  assert.equal(countAvailablePaperIndexes([
    { id: 'paper_indexes', status: 'unavailable' },
    { id: 'researchers', status: 'available' },
    { id: 'institutions', status: 'available' },
  ]), 0);
});

test('provider failures preserve HTTP status for accurate source messaging', () => {
  assert.equal(httpStatusFromError(new Error('Europe PMC request failed: 503')), 503);
  assert.equal(httpStatusFromError(new Error('Semantic Scholar request failed: 429')), 429);
  assert.equal(httpStatusFromError(new Error('fetch failed')), null);
  assert.equal(formatUnavailableSource({ label: 'Europe PMC', error_status: 503 }), 'Europe PMC is temporarily unavailable (HTTP 503)');
  assert.equal(formatUnavailableSource({ label: 'Semantic Scholar', error_status: 429 }), 'Semantic Scholar is rate limited (HTTP 429)');
  assert.equal(formatUnavailableSource({ label: 'arXiv' }), 'arXiv did not respond');
});

test('EYRA distinguishes complete source outage from partial retrieval and healthy empty results', () => {
  const allDown = [
    { label: 'OpenAlex', status: 'unavailable', error_code: 'DISCOVERY_RATE_LIMIT_UNAVAILABLE' },
    { label: 'arXiv', status: 'unavailable', error_code: 'DISCOVERY_RATE_LIMIT_UNAVAILABLE' },
    { label: 'Grants.gov', status: 'unavailable' },
  ];
  const warning = formatRetrievalWarning(allDown);
  assert.match(warning, /^Live retrieval unavailable: /);
  assert.match(warning, /OpenAlex could not be reached through EYLO/);
  assert.match(warning, /Grants\.gov did not respond/);
  assert.doesNotMatch(warning, /Partial live retrieval/);
  assert.match(formatRetrievalWarning([
    { label: 'OpenAlex', status: 'available' },
    { label: 'arXiv', status: 'unavailable' },
  ]), /^Partial live retrieval: /);
  assert.equal(formatRetrievalWarning([{ label: 'OpenAlex', status: 'available' }]), '');
  assert.equal(formatRetrievalWarning([]), '');
});

test('conflicting or malformed paper-index receipts cannot inflate source coverage', () => {
  const valid = { id: 'openalex', status: 'available' };
  const crossref = { id: 'crossref', status: 'available' };
  assert.equal(countAvailablePaperIndexes([valid, valid]), 1);
  for (const status of ['unavailable', 'unknown', undefined, null, true]) {
    const conflicting = { id: 'openalex', status };
    assert.equal(countAvailablePaperIndexes([valid, conflicting, crossref]), 1);
    assert.equal(countAvailablePaperIndexes([conflicting, valid, crossref]), 1);
  }
  for (const value of [null, {}, 42, 'available']) assert.equal(countAvailablePaperIndexes(value), 0);
  assert.equal(countAvailablePaperIndexes([null, undefined, [], valid]), 1);
});

test('one busy index does not raise a warning; too few answers do', () => {
  const bundle = down => PAPER_INDEX_SOURCE_IDS.map(id => ({ id, status: down.includes(id) ? 'unavailable' : 'available' }));
  assert.equal(enoughPaperIndexes(bundle(['semantic_scholar'])), true);
  assert.equal(enoughPaperIndexes(bundle(['semantic_scholar', 'arxiv'])), true);
  assert.equal(enoughPaperIndexes(bundle(['semantic_scholar', 'arxiv', 'crossref'])), false);
  assert.equal(enoughPaperIndexes(bundle(PAPER_INDEX_SOURCE_IDS)), false);
  assert.equal(enoughPaperIndexes([{ id: 'grants', status: 'unavailable' }]), true);
});
