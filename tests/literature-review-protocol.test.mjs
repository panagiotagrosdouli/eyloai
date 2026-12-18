import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyReviewProtocol,
  validateReviewProtocol,
  REVIEW_SCREENING_LIMIT,
  screeningCounts, fullTextScreeningCounts,
  reviewProtocolSnapshot,
  isSafeLiteratureSourceUrl,
  hasUnsavedReviewChanges,
  reviewProtocolDraftKey,
  screeningLogCsv, verifyReviewProtocolSave,
} from '../src/lib/literature-review-protocol.mjs';

const full = {
  ...emptyReviewProtocol(),
  question: 'Do interventions alter a prespecified patient-reported outcome?',
  search_strings: '("intervention") AND ("outcome")',
  search_databases: 'Europe PMC, Crossref',
  inclusion_criteria: 'Human intervention studies with reported outcomes',
  exclusion_criteria: 'Non-intervention reports',
  search_date: '2026-11-11',
  screening: [
    { paper_id: 'paper-a', decision: 'include', reason: 'Meets predefined criteria' },
    { paper_id: 'paper-b', decision: 'exclude', reason: 'Not an intervention study' },
  ],
};

test('review protocol normalizes and accepts a reproducible, human-reviewed screening log', () => {
  const result = validateReviewProtocol(full, ['paper-a', 'paper-b']);
  assert.equal(result.ok, true);
  assert.equal(result.protocol.version, 1);
  assert.deepEqual(screeningCounts(result.protocol), {
    considered: 2, included: 1, excluded: 1, undecided: 0,
  });
});

test('protocol cannot be saved without a question, search, inclusion and exclusion criteria', () => {
  const result = validateReviewProtocol(emptyReviewProtocol(), []);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(message => /research question/i.test(message)));
  assert.ok(result.errors.some(message => /search string/i.test(message)));
  assert.ok(result.errors.some(message => /inclusion and exclusion/i.test(message)));
});

test('cross-account or unsaved paper identifiers are rejected instead of persisted', () => {
  const result = validateReviewProtocol({
    ...full,
    screening: [{ paper_id: 'another-account-paper', decision: 'include', reason: '' }],
  }, ['paper-a', 'paper-b']);
  assert.equal(result.ok, false);
  assert.equal(result.protocol.screening.length, 0);
});

test('duplicate decisions and exclusion without human explanation fail validation', () => {
  const result = validateReviewProtocol({
    ...full,
    screening: [
      { paper_id: 'paper-a', decision: 'exclude', reason: '' },
      { paper_id: 'paper-a', decision: 'include', reason: '' },
    ],
  }, ['paper-a']);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(message => /reason/.test(message)));
  assert.ok(result.errors.some(message => /duplicate/.test(message)));
});

test('invalid calendar dates and oversized screening sets are rejected', () => {
  assert.equal(REVIEW_SCREENING_LIMIT, 100);
  const invalid = validateReviewProtocol({ ...full, search_date: '2026-02-30' }, ['paper-a', 'paper-b']);
  assert.equal(invalid.ok, false);
  const oversizedIds = Array.from({ length: 101 }, (_, i) => 'paper-' + i);
  const oversized = validateReviewProtocol({
    ...full,
    screening: oversizedIds.map(paper_id => ({ paper_id, decision: 'undecided' })),
  }, oversizedIds);
  assert.equal(oversized.ok, false);
  assert.ok(oversized.errors.some(message => /maximum of 100/.test(message)));
});

test('JSON export includes only authorized saved-paper snapshots, not invented source metadata', () => {
  const snapshot = reviewProtocolSnapshot(
    { id: 'project-a', title: 'Cancer Review' },
    { ...full, screening: [...full.screening, { paper_id: 'not-in-library', decision: 'include' }] },
    [
      { id: 'paper-a', title: 'A real saved paper', doi: '10.1234/test', url: 'https://doi.org/10.1234/test', year: 2024 },
      { id: 'paper-b', title: 'Another saved paper', doi: '', url: 'https://openalex.org/W123', year: 2025 },
    ],
    '2026-11-11T08:00:00.000Z',
  );
  assert.equal(snapshot.protocol.screening.length, 2);
  assert.equal(snapshot.counts.included, 1);
  assert.equal(snapshot.counts.excluded, 1);
  assert.match(snapshot.reporting_note, /Not a PRISMA-compliant/);
  assert.equal(JSON.stringify(snapshot).includes('not-in-library'), false);
});

test('external source links reject executable schemes, embedded credentials and relative URLs', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,bad', 'file:///root/key',
    'https://user:pass@publisher.example/article', '../relative', '//publisher.example/article']) {
    assert.equal(isSafeLiteratureSourceUrl(url), false, url);
  }
  assert.equal(isSafeLiteratureSourceUrl('https://doi.org/10.1234/example'), true);
});

test('dirty-state check preserves incomplete user edits and ignores server save timestamps', () => {
  const saved = { ...emptyReviewProtocol(), question: 'Initial question', updated_at: '2026-11-11T00:00:00Z' };
  const edited = { ...saved, question: 'Updated, currently incomplete question' };
  assert.equal(hasUnsavedReviewChanges(edited, saved), true);
  assert.equal(hasUnsavedReviewChanges({ ...saved, updated_at: '2099-01-01T00:00:00Z' }, saved), false);
  assert.equal(hasUnsavedReviewChanges(saved, saved), false);
});

test('screening reorder does not imply unsaved changes; changed decisions do', () => {
  const a = { ...full, screening: [...full.screening] };
  const reordered = { ...full, screening: [...full.screening].reverse() };
  assert.equal(reviewProtocolDraftKey(a), reviewProtocolDraftKey(reordered));
  assert.equal(hasUnsavedReviewChanges(a, reordered), false);
  assert.equal(hasUnsavedReviewChanges(a, {
    ...full,
    screening: full.screening.map(item => item.paper_id === 'paper-b' ? { ...item, reason: 'Different reason' } : item),
  }), true);
});

test('CSV screening log exports only verified snapshot rows with Excel-safe formula escaping', () => {
  const snapshot = reviewProtocolSnapshot(
    { id: 'owned-project', title: 'Evidence review' },
    { ...full, screening: [{ paper_id: 'paper-a', decision: 'exclude', reason: '=HYPERLINK("https://evil.example")' }] },
    [{ id: 'paper-a', title: '+SUM(1,1)', doi: '10.1234/real', url: 'https://doi.org/10.1234/real', year: 2026 }],
    '2026-11-11T10:00:00Z',
  );
  const csv = screeningLogCsv(snapshot);
  assert.match(csv, /^paper_id,title,doi,url,year,decision,reason\r\n/);
  assert.ok(csv.includes(String.raw`"'+SUM(1,1)"`));
  assert.ok(csv.includes(String.raw`"'=HYPERLINK(""https://evil.example"")"`));
  assert.equal(csv.split('\r\n').length, 3);
  assert.equal(csv.includes('not-in-library'), false);
});

test('CSV also neutralizes leading whitespace or tab before spreadsheet formulas', () => {
  const csv = screeningLogCsv({ protocol: { screening: [{
    paper_id: 'paper-a', title: '\t=1+1', doi: '10.1234/test', url: '', year: 2026,
    decision: 'include', reason: '  +1+1',
  }] } });
  assert.ok(csv.includes(`"'\t=1+1"`));
  assert.ok(csv.includes(`"'  +1+1"`));
});

test('malformed decisions, types and oversized criteria are rejected instead of silently rewritten', () => {
  for (const patch of [{version:2},{review_type:'unknown'},{question:'x'.repeat(501)},{inclusion_criteria:'x'.repeat(4001)},{screening:{}},{screening:[{paper_id:'paper-a',decision:'unknown'}]},{screening:[{paper_id:'paper-a',decision:'exclude',reason:'x'.repeat(501)}]},{screening:[{paper_id:' paper-a',decision:'include'}]},{screening:[null]}]) {
    assert.equal(validateReviewProtocol({...full,...patch},['paper-a','paper-b']).ok,false);
  }
});
test('protocol receipt must match project, revision timestamp and screening decisions', () => {
  const ids=['paper-a','paper-b'];
  const intended={...validateReviewProtocol(full,ids).protocol,updated_at:'2026-12-13T10:00:00Z'};
  const saved={id:'project-a',updated_date:'2026-12-13T10:00:01Z',review_protocol:intended};
  assert.doesNotThrow(()=>verifyReviewProtocolSave(saved,'project-a',intended,ids));
  for (const bad of [{...saved,id:'other'},{...saved,updated_date:null},{...saved,review_protocol:null},{...saved,review_protocol:{...intended,screening:[]}},{...saved,review_protocol:{...intended,updated_at:'2026-12-13T11:00:00Z'}}]) assert.throws(()=>verifyReviewProtocolSave(bad,'project-a',intended,ids),/could not be verified/);
});
test('protocol export does not emit credential-bearing source URLs', () => {
  const snapshot=reviewProtocolSnapshot({id:'project-a'},full,[{id:'paper-a',url:'https://user:secret@example.com/paper'},{id:'paper-b',url:'https://doi.org/10.1234/example'}],'2026-12-13T10:00:00Z');
  assert.equal(snapshot.protocol.screening[0].url,'');
  assert.equal(snapshot.protocol.screening[1].url,'https://doi.org/10.1234/example');
});


test('full-text assessment remains separate, is exported and is covered by save receipts', () => {
  const input = {...full,screening:[{...full.screening[0],full_text_decision:'include',full_text_reason:'Methods p. 3'},full.screening[1]]};
  const checked=validateReviewProtocol(input,['paper-a','paper-b']);
  assert.equal(checked.ok,true);
  assert.deepEqual(fullTextScreeningCounts(checked.protocol),{eligible:1,included:1,excluded:0,not_retrieved:0,not_assessed:0});
  assert.equal(hasUnsavedReviewChanges(input,full),true);
  const snapshot=reviewProtocolSnapshot({id:'p'},checked.protocol,[{id:'paper-a'},{id:'paper-b'}],'now');
  assert.equal(snapshot.protocol.screening[0].full_text_reason,'Methods p. 3');
  assert.equal(snapshot.full_text_counts.included,1);
  assert.match(screeningLogCsv(snapshot),/full_text_decision,full_text_reason/);
  const intended={...checked.protocol,updated_at:'2026-12-15T10:00:00Z'};
  const saved={id:'p',updated_date:'2026-12-15T10:00:01Z',review_protocol:{...intended,screening:full.screening}};
  assert.throws(()=>verifyReviewProtocolSave(saved,'p',intended,['paper-a','paper-b']),/could not be verified/);
});
test('full-text decisions need title inclusion, valid status and a recorded reason', () => {
  for(const record of [
    {...full.screening[1],full_text_decision:'include',full_text_reason:'Read'},
    {...full.screening[0],full_text_decision:'exclude'},
    {...full.screening[0],full_text_decision:'invented',full_text_reason:'Read'},
    {...full.screening[0],full_text_decision:'not_retrieved',full_text_reason:123},
  ]) assert.equal(validateReviewProtocol({...full,screening:[record]},['paper-a','paper-b']).ok,false);
  assert.equal(fullTextScreeningCounts(full).not_assessed,1);
  assert.equal(validateReviewProtocol(full,['paper-a','paper-b']).ok,true);
});


test('researcher risk-of-bias appraisal requires full-text inclusion and complete instrument-specific fields', () => {
  const appraisal={instrument:'Researcher selected tool v1',scope:'Primary outcome',judgment:'Tool-specific concern',rationale:'Methods p. 4'};
  const row={...full.screening[0],full_text_decision:'include',full_text_reason:'Methods read',bias_appraisal:appraisal};
  const input={...full,screening:[row]};
  const checked=validateReviewProtocol(input,['paper-a']);
  assert.equal(checked.ok,true);
  assert.deepEqual(checked.protocol.screening[0].bias_appraisal,appraisal);
  assert.equal(hasUnsavedReviewChanges(input,{...input,screening:[{...row,bias_appraisal:null}]}),true);
  const snapshot=reviewProtocolSnapshot({id:'p'},checked.protocol,[{id:'paper-a'}],'now');
  assert.deepEqual(snapshot.protocol.screening[0].bias_appraisal,appraisal);
  assert.match(screeningLogCsv(snapshot),/bias_instrument,bias_scope,bias_judgment,bias_rationale/);
  const intended={...checked.protocol,updated_at:'2026-12-15T10:00:00Z'};
  const saved={id:'p',updated_date:'2026-12-15T10:00:01Z',review_protocol:{...intended,screening:[{...row,bias_appraisal:null}]}};
  assert.throws(()=>verifyReviewProtocolSave(saved,'p',intended,['paper-a']),/could not be verified/);
  for (const patch of [{full_text_decision:'exclude'},{bias_appraisal:{...appraisal,scope:''}},{bias_appraisal:{...appraisal,rationale:123}},{bias_appraisal:{...appraisal,score:99}}]) assert.equal(validateReviewProtocol({...input,screening:[{...row,...patch}]},['paper-a']).ok,false);
});


test('researcher extraction stores multiple result scopes, exports source locations and verifies save receipts', () => {
  const result={outcome:'Primary outcome',timepoint:'12 weeks',comparison:'A versus B',reported_result:'Reported effect estimate: 1.2',source_location:'Table 2'};
  const data_extraction={study_design:'Randomized trial',population:'Adults',results:[result,{...result,outcome:'Secondary outcome',source_location:'Table 3'}]};
  const row={...full.screening[0],full_text_decision:'include',full_text_reason:'Read full text',data_extraction};
  const input={...full,screening:[row]};
  const checked=validateReviewProtocol(input,['paper-a']);
  assert.equal(checked.ok,true);
  assert.deepEqual(checked.protocol.screening[0].data_extraction,data_extraction);
  assert.equal(hasUnsavedReviewChanges(input,{...input,screening:[{...row,data_extraction:null}]}),true);
  const snapshot=reviewProtocolSnapshot({id:'p'},checked.protocol,[{id:'paper-a'}],'now');
  assert.deepEqual(snapshot.protocol.screening[0].data_extraction,data_extraction);
  assert.match(screeningLogCsv(snapshot),/data_extraction_json/);
  assert.match(screeningLogCsv(snapshot),/Table 3/);
  const intended={...checked.protocol,updated_at:'2026-12-15T10:00:00Z'};
  const saved={id:'p',updated_date:'2026-12-15T10:00:01Z',review_protocol:{...intended,screening:[{...row,data_extraction:null}]}};
  assert.throws(()=>verifyReviewProtocolSave(saved,'p',intended,['paper-a']),/could not be verified/);
  for(const patch of [{full_text_decision:'exclude'},{data_extraction:{...data_extraction,results:[{...result,source_location:''}]}},{data_extraction:{...data_extraction,results:Array(1)}},{data_extraction:{...data_extraction,results:Array(11).fill(result)}},{data_extraction:{...data_extraction,results:[{...result,reported_result:123}]}}]) assert.equal(validateReviewProtocol({...input,screening:[{...row,...patch}]},['paper-a']).ok,false);
});


test('malformed authorized identifiers never validate a screening record by coercion', () => {
  const input = { ...full, screening: [full.screening[0]] };
  for (const ids of [null, {}, 'paper-a', [['paper-a']], [{ toString: () => 'paper-a' }], ['paper-a', null], Array(1)]) {
    const result = validateReviewProtocol(input, ids);
    assert.equal(result.ok, false);
  }
  assert.equal(validateReviewProtocol(input, ['paper-a']).ok, true);
});

test('protocol exports require exact saved and screened paper identifiers', () => {
  const project = { id: 'owned-project' };
  const input = { ...full, screening: [full.screening[0], { paper_id: ['paper-b'], decision: 'include' }, null] };
  const snapshot = reviewProtocolSnapshot(project, input, [{ id: ['paper-a'], title: 'Wrong paper' }, { id: 'paper-b', title: 'Wrong screening' }], 'now');
  assert.equal(snapshot.protocol.screening.length, 0);
  assert.equal(snapshot.counts.considered, 0);
  const valid = reviewProtocolSnapshot(project, input, [{ id: 'paper-a', title: 'Actual source' }], 'now');
  assert.equal(valid.protocol.screening.length, 1);
  assert.equal(valid.protocol.screening[0].title, 'Actual source');
});

test('source links must be literal unambiguous HTTP(S) strings', () => {
  for (const url of [['https://example.org/paper'], { toString: () => 'https://example.org/paper' },
    ' https://example.org/paper', 'https:///example.org/paper', 'https://example.org/a b',
    'https://example.org/a\\b', 'https://example.org/a\nb']) {
    assert.equal(isSafeLiteratureSourceUrl(url), false);
  }
  for (const url of ['http://example.org/archive', 'HTTPS://EXAMPLE.org/paper%20name']) {
    assert.equal(isSafeLiteratureSourceUrl(url), true);
  }
});
