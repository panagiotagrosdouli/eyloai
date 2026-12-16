import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareCitationMetadata,
  citationVerificationPresentation,
  normalizeDoi,
  verifyCitation,
} from '../src/lib/citation-verification.mjs';

const saved = {
  doi: 'https://doi.org/10.1234/Example',
  title: 'A Trial: Results.',
  authors: 'Alice Smith, Bob Jones',
  year: 2024,
};
const crossref = {
  DOI: '10.1234/example',
  title: ['A Trial Results'],
  author: [{ given: 'Alice', family: 'Smith' }, { given: 'Bob', family: 'Jones' }],
  published: { 'date-parts': [[2024, 5, 2]] },
  'container-title': ['Journal of Testing'],
};

test('DOI normalization accepts resolver links and DOI prefixes without guessing malformed identifiers', () => {
  assert.equal(normalizeDoi('doi: https://doi.org/10.1234/Example'), '10.1234/example');
  assert.equal(normalizeDoi('http://dx.doi.org/10.5555/ABC%2Fxyz'), '10.5555/abc/xyz');
  assert.equal(normalizeDoi('https://example.com/10.1234/x'), '');
  assert.equal(normalizeDoi('10.12/x'), '');
  assert.equal(normalizeDoi('10.1234/has space'), '');
});

test('matching DOI, title, year and first author surname are verified against Crossref', () => {
  const result = compareCitationMetadata(saved, crossref);
  assert.equal(result.status, 'Verified');
  assert.deepEqual(result.fields.map(item => item.status), ['match', 'match', 'match', 'match']);
  assert.equal(result.journal, 'Journal of Testing');
  assert.match(result.note, /does not establish scientific correctness/);
  assert.equal(result.retractionStatus, 'No Crossref update notice listed');
  assert.deepEqual(result.updateNotices, []);
  assert.match(result.note, /absent notice does not confirm/);
});

test('Crossref retraction notices are surfaced with their source, related DOI, and date', () => {
  const result = compareCitationMetadata(saved, {
    ...crossref,
    'updated-by': [{
      DOI: '10.9876/retraction-notice',
      type: 'retraction',
      label: 'Retraction',
      source: 'retraction-watch',
      updated: { 'date-parts': [[2025, 3, 1]] },
    }],
  });
  assert.equal(result.status, 'Verified');
  assert.equal(result.retractionStatus, 'Retraction notice found for this work');
  assert.deepEqual(result.updateNotices, [{
    doi: '10.9876/retraction-notice',
    type: 'retraction',
    label: 'Retraction',
    source: 'retraction-watch',
    updated: 2025,
    isRetraction: true,
  }]);
});

test('other Crossref update notices are not mislabelled as retractions', () => {
  const result = compareCitationMetadata(saved, {
    ...crossref,
    'updated-by': [{ DOI: '10.9876/correction', type: 'correction', label: 'Correction', source: 'publisher' }],
  });
  assert.equal(result.retractionStatus, 'Other update notice listed');
  assert.equal(result.updateNotices[0].isRetraction, false);
});

test('a retraction notice DOI is not described as being retracted itself', () => {
  const result = compareCitationMetadata(saved, {
    ...crossref,
    'update-to': [{ DOI: '10.9876/original-work', type: 'retraction', label: 'Retraction' }],
  });
  assert.equal(result.retractionStatus, 'This DOI is an update notice for another work');
  assert.deepEqual(result.updateNotices, []);
  assert.equal(result.updatedWorks[0].doi, '10.9876/original-work');
});

test('partial retractions and explicitly typed corrections preserve their distinct meanings', () => {
  const result = compareCitationMetadata(saved, {
    ...crossref,
    'updated-by': [
      { DOI: '10.9876/partial', type: 'partial_retraction' },
      { DOI: '10.9876/corr', type: 'correction', label: 'Correction about a prior retraction notice' },
    ],
  });
  assert.equal(result.retractionStatus, 'Partial retraction notice found for this work');
  assert.deepEqual(result.updateNotices.map(update => update.isRetraction), [true, false]);
});

test('disagreements and missing fields remain visible as partial verification', () => {
  const mismatch = compareCitationMetadata(
    { ...saved, title: 'Different saved title', year: 2022, authors: 'Alice Taylor' },
    crossref,
  );
  assert.equal(mismatch.status, 'Partially verified');
  assert.deepEqual(mismatch.fields.filter(item => item.status === 'mismatch').map(item => item.label), [
    'Title', 'Publication year', 'First author surname',
  ]);

  const missing = compareCitationMetadata({ doi: saved.doi }, { DOI: crossref.DOI });
  assert.equal(missing.status, 'Partially verified');
  assert.equal(missing.fields.filter(item => item.status === 'unavailable').length, 3);
});

test('an absent or mismatching DOI is unverified and never treated as a match', () => {
  assert.equal(compareCitationMetadata({ title: saved.title }, crossref).status, 'Unverified');
  assert.equal(compareCitationMetadata(saved, { ...crossref, DOI: '10.4321/other' }).status, 'Unverified');
});

test('verification requests only the exact DOI proxy and handles missing records and provider failures', async () => {
  let requestedUrl = '';
  let requestedOptions;
  const verified = await verifyCitation(saved, async (url, options) => {
    requestedUrl = url;
    requestedOptions = options;
    return new Response(JSON.stringify({ message: crossref }), { status: 200 });
  });
  assert.equal(verified.status, 'Verified');
  assert.equal(new URL('https://eylo.test' + requestedUrl).searchParams.get('provider'), 'crossref');
  assert.equal(new URL('https://eylo.test' + requestedUrl).searchParams.get('doi'), '10.1234/example');
  assert.equal(requestedOptions.headers.accept, 'application/json');

  const retracted = await verifyCitation(saved, async () => Response.json({
    message: {
      ...crossref,
      'updated-by': [{ DOI: '10.9876/retraction-notice', type: 'retraction', source: 'publisher' }],
    },
  }));
  assert.equal(retracted.status, 'Verified', 'bibliographic fields still match');
  assert.match(retracted.note, /does not establish scientific correctness/);
  assert.equal(retracted.retractionStatus, 'Retraction notice found for this work');
  assert.equal(retracted.updateNotices[0].doi, '10.9876/retraction-notice');


  const notFound = await verifyCitation(saved, async () => new Response('', { status: 404 }));
  assert.equal(notFound.status, 'Unverified');
  assert.match(notFound.note, /did not return a record/);
  await assert.rejects(
    verifyCitation(saved, async () => new Response('', { status: 503 })),
    /Crossref verification failed \(503\)/,
  );
});

test('verification with no DOI performs no network request', async () => {
  let called = false;
  const result = await verifyCitation({ title: 'No identifier' }, async () => {
    called = true;
    return new Response('{}');
  });
  assert.equal(result.status, 'Unverified');
  assert.equal(called, false);
});

test('presentation never portrays matching bibliographic metadata as scientific validation', () => {
  assert.deepEqual(citationVerificationPresentation(compareCitationMetadata(saved, crossref)), { label: 'Metadata match only', tone: 'neutral' });
  for (const [type, tone, caution] of [['retraction', 'danger', 'retracted'], ['partial_retraction', 'warning', 'partially_retracted'], ['correction', 'warning', 'review_updates']]) {
    const result = compareCitationMetadata(saved, { ...crossref, 'updated-by': [{ type }] });
    assert.equal(result.status, 'Verified');
    assert.equal(result.evidenceCaution, caution);
    assert.equal(citationVerificationPresentation(result).tone, tone);
  }
  const notice = compareCitationMetadata(saved, { ...crossref, 'update-to': [{ type: 'retraction' }] });
  assert.equal(citationVerificationPresentation(notice).tone, 'warning');
  assert.equal(citationVerificationPresentation(compareCitationMetadata({}, crossref)).label, 'Metadata unverified');
});


test('empty normalized titles and malformed title shapes cannot produce verified metadata', () => {
  for (const [savedTitle, sourceTitle] of [['...', ['!!!']], ['A', 'A Trial Results'], [42, [42]], ['[object Object]', [{}]]]) {
    const result = compareCitationMetadata({ ...saved, title: savedTitle }, { ...crossref, title: sourceTitle });
    assert.equal(result.status, 'Partially verified');
    assert.equal(result.fields.find(item => item.label === 'Title').status, 'unavailable');
  }
});

test('publication years require valid four-digit values and fall back only to a valid source date', () => {
  for (const year of [true, [2024], '2.024e3', 999, 2024.5]) {
    const result = compareCitationMetadata({ ...saved, year }, crossref);
    assert.equal(result.status, 'Partially verified');
    assert.equal(result.fields.find(item => item.label === 'Publication year').status, 'unavailable');
  }
  const valid = compareCitationMetadata({ ...saved, year: '2024' }, {
    ...crossref, published: { 'date-parts': [[[]]] }, 'published-online': { 'date-parts': [[2024]] },
  });
  assert.equal(valid.status, 'Verified');
  const invalid = compareCitationMetadata(saved, { ...crossref, published: { 'date-parts': [[true]] } });
  assert.equal(invalid.fields.find(item => item.label === 'Publication year').status, 'unavailable');
});

test('compound family names compare all surname tokens rather than the last token alone', () => {
  const record = { ...crossref, author: [{ given: 'Alice', family: 'van Vries' }] };
  assert.equal(compareCitationMetadata({ ...saved, authors: 'Alice van Vries, Bob Jones' }, record).status, 'Verified');
  const mismatch = compareCitationMetadata({ ...saved, authors: 'Alice de Vries, Bob Jones' }, record);
  assert.equal(mismatch.status, 'Partially verified');
  assert.equal(mismatch.fields.find(item => item.label === 'First author surname').status, 'mismatch');
  const malformed = compareCitationMetadata(saved, { ...crossref, author: [{ family: ['Smith'] }] });
  assert.equal(malformed.fields.find(item => item.label === 'First author surname').status, 'unavailable');
});

test('integrity notice types and dates stay separate from bibliographic agreement', () => {
  const record = compareCitationMetadata(saved, {...crossref, 'updated-by': [
    {type:'expression_of_concern', DOI:'10.9876/concern', source:'publisher', updated:{'date-parts':[[2025,3,1]]}},
    {type:'correction', updated:{'date-parts':[[2025,2]]}},
  ]});
  assert.equal(record.status,'Verified');
  assert.equal(record.evidenceCaution,'expression_of_concern');
  assert.equal(record.integrityNotices[0].noticeDate,'2025-03-01');
  assert.equal(record.integrityNotices[0].source,'publisher');
  assert.equal(record.integrityNotices[1].noticeDate,'2025-02');
  assert.match(citationVerificationPresentation(record).label,/Expression of concern/);
  const withdrawal=compareCitationMetadata(saved,{...crossref,'updated-by':[{type:'withdrawal'}]});
  assert.equal(withdrawal.evidenceCaution,'withdrawn_or_removed');
  const malformed=compareCitationMetadata(saved,{...crossref,'updated-by':[{type:['retraction'],label:'RETRACTED'}]});
  assert.equal(malformed.evidenceCaution,'review_updates');
  assert.equal(malformed.integrityNotices[0].kind,'unknown');
  const inverse=compareCitationMetadata(saved,{...crossref,'update-to':[{type:'retraction'}]});
  assert.equal(inverse.evidenceCaution,'review_updates');
  assert.deepEqual(inverse.integrityNotices,[]);
  assert.equal(compareCitationMetadata(saved,{...crossref,DOI:'10.9999/other','updated-by':[{type:'retraction'}]}).integrityNotices,undefined);
});


test('malformed DOI types cannot coerce to valid identifiers or trigger a provider request', async () => {
  for (const doi of [[crossref.DOI], { toString: () => crossref.DOI }, 1234, true, null]) {
    assert.equal(normalizeDoi(doi), '');
    assert.equal(compareCitationMetadata({ ...saved, doi }, crossref).status, 'Unverified');
    assert.equal(compareCitationMetadata(saved, { ...crossref, DOI: doi }).status, 'Unverified');
    const result = await verifyCitation({ ...saved, doi }, async () => { throw new Error('Unexpected request'); });
    assert.equal(result.status, 'Unverified');
  }
  await assert.rejects(verifyCitation(saved, async () => Response.json({ message: [crossref] })), /unreadable metadata response/);
});


test('malformed provider display metadata is not exposed as valid journal or notice year', () => {
  for (const container of ['Journal', [42], [{ name: 'Journal' }], [null], []]) {
    const result = compareCitationMetadata(saved, { ...crossref, 'container-title': container });
    assert.equal(result.journal, '');
    assert.equal(result.status, 'Verified');
  }
  for (const parts of [[2025, 2, 30], [2025, 13], [2025, 1, 1, 1], ['2025'], [true], [{ year: 2025 }]]) {
    const result = compareCitationMetadata(saved, {
      ...crossref, 'updated-by': [{ type: 'retraction', updated: { 'date-parts': [parts] } }],
    });
    assert.equal(result.updateNotices[0].updated, null);
    assert.equal(result.integrityNotices[0].noticeDate, null);
    assert.equal(result.evidenceCaution, 'retracted');
  }
  for (const parts of [[2024], [2024, 2], [2024, 2, 29]]) {
    const result = compareCitationMetadata(saved, {
      ...crossref, 'updated-by': [{ type: 'correction', updated: { 'date-parts': [parts] } }],
    });
    assert.equal(result.updateNotices[0].updated, 2024);
  }
  const invalid = compareCitationMetadata({ ...saved, doi: { invalid: true } }, { ...crossref, DOI: [crossref.DOI] });
  assert.equal(invalid.status, 'Unverified');
  assert.equal(invalid.fields[0].savedValue, 'Not provided');
  assert.equal(invalid.fields[0].sourceValue, 'Not returned');
});
