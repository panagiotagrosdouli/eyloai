import test from 'node:test';
import assert from 'node:assert/strict';
import { filterUnsupportedEvidenceClaims, traceableGapHypotheses } from '../src/lib/research-provenance.mjs';

test('never outputs uncited or invented literature-gap claims', () => {
  assert.deepEqual(traceableGapHypotheses(['No evidence', 'Hypothesis [P99]', 'Possible gap [P1]'], 1), ['Possible gap [P1]']);
});

test('rejects missing and invalid citations even if another citation is valid', () => {
  assert.deepEqual(traceableGapHypotheses(['Gap [P1] [P0]', 'Gap [P1] [P13]', 'Gap [P2]'], 2), ['Gap [P2]']);
});

test('rejects gaps without retrieved literature and handles malformed input', () => {
  assert.deepEqual(traceableGapHypotheses(['Maybe [P1]'], 0), []);
  assert.deepEqual(traceableGapHypotheses(null, 10), []);
  assert.deepEqual(traceableGapHypotheses([null, 4, ' '], 10), []);
});

test('only first twelve supplied context papers can be cited', () => {
  assert.deepEqual(traceableGapHypotheses(['Supported by sample [P12]', 'Not in sample [P13]'], 100), ['Supported by sample [P12]']);
});

test('filters EYRA findings and trends with missing or out-of-range evidence citations', () => {
  const analysis = filterUnsupportedEvidenceClaims({
    key_findings: [
      { finding: 'Supported paper claim', evidence: 'Source [P2]' },
      { finding: 'Unsupported claim', evidence: 'No source provided' },
      { finding: 'Invented source', evidence: 'Source [P13]' },
      { finding: 'Researcher claim', evidence: 'Authorship record [Researcher 2]' },
      { finding: 'Unknown researcher', evidence: 'Authorship record [Researcher 7]' },
    ],
    trends: [
      { title: 'Supported trend', evidence: 'Paper [P1]' },
      { title: 'Uncited trend', evidence: 'No paper supplied' },
      { title: 'Researcher-only trend', evidence: 'Person [Researcher 1]' },
    ],
    suggested_roles: [
      { role: 'Supported role', evidence: 'Need shown in [P3]' },
      { role: 'Uncited role', evidence: '' },
    ],
    research_gaps: ['Cited sample limitation [P1]', 'Invented citation [P14]'],
    goal_analysis: 'The source-grounded summary is retained.',
  }, { paperCount: 12, researcherCount: 6 });

  assert.deepEqual(analysis.key_findings.map(item => item.finding), ['Supported paper claim', 'Researcher claim']);
  assert.deepEqual(analysis.trends.map(item => item.title), ['Supported trend']);
  assert.deepEqual(analysis.suggested_roles.map(item => item.role), ['Supported role']);
  assert.deepEqual(analysis.research_gaps, ['Cited sample limitation [P1]']);
  assert.equal(analysis.goal_analysis, 'The source-grounded summary is retained.');
});

test('valid citations cannot hide malformed, grouped, padded or out-of-scope source identifiers', () => {
  const malformed = ['[P1, P99]', '[P1-P2]', '[P01]', '[p2]', '[P 2]', '[Researcher 1]', '[Institution 1]', '[R1]', '[P999999999999999999999]'];
  for (const token of malformed) {
    const text = 'Candidate [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([text], 2), [], token);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ trends: [{ evidence: text }] }, {paperCount: 2, researcherCount: 1}).trends, [], token);
  }
  assert.deepEqual(traceableGapHypotheses(['Candidate [P1] [P2] [sample limitation]'],2), ['Candidate [P1] [P2] [sample limitation]']);
});
test('researcher references retain their explicit scope and malformed counts fail closed', () => {
  const items = [{evidence:'[P1] [Researcher 1]'}, {evidence:'[P1] [Researcher 01]'}, {evidence:'[P1] [Researcher 2]'}];
  assert.deepEqual(filterUnsupportedEvidenceClaims({key_findings:items},{paperCount:1,researcherCount:1}).key_findings,[items[0]]);
  for (const count of [Infinity, NaN, 1.5, '2', -1, null]) assert.deepEqual(traceableGapHypotheses(['Gap [P1]'],count),[]);
});

test('multiline source-like brackets cannot evade canonical identifier checks', () => {
  for (const token of ['[P99\n]', '[P\n99]', '[P2\r\n]', '[\nP2]', '[Researcher\n1]']) {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [], token);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [{ evidence }] },
      { paperCount: 2, researcherCount: 2 }).key_findings, [], token);
  }
});
test('unclosed or nested source-like groups cannot hide an unknown source', () => {
  for (const token of ['[P99', '[P99, [P1]]', '[P2, [P1]]', '[Researcher 99']) {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [], token);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [{ evidence }] },
      { paperCount: 2, researcherCount: 2 }).key_findings, [], token);
  }
});
test('signed and noncanonical decimal source identifiers are not prose', () => {
  for (const token of ['[P-99]', '[P+1]', '[Researcher -1]', '[P９９]', '[P٢]']) {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [], token);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [{ evidence }] },
      { paperCount: 2, researcherCount: 2 }).key_findings, [], token);
  }
});
test('canonical citations and ordinary bracketed annotations remain accepted', () => {
  const ordinary = 'Claim [P1] [P2] [sample limitation\nnot causal] [p-value below threshold] [R statistical package]';
  assert.deepEqual(traceableGapHypotheses([ordinary], 2), [ordinary]);
  const finding = { evidence: 'Claim [Researcher 2] [P1] [methods note]' };
  assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [finding] },
    { paperCount: 2, researcherCount: 2 }).key_findings, [finding]);
  assert.deepEqual(traceableGapHypotheses(['[P1\n]'], 1), []);
});

test('Unicode lookalikes and invisible format characters never become canonical citations', () => {
  for (const token of ['[P−99]', '[P＋99]', '[P\u200b99]', '[Ｐ99]', '[P−1]', '[Ｐ1]',
    '[P\u20601]', '[Ｐ−９９]', '[Researcher\u200b 1]']) {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [], token);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [{ evidence }] },
      { paperCount: 2, researcherCount: 2 }).key_findings, [], token);
    assert.deepEqual(traceableGapHypotheses([token], 2), [], token);
  }
});
test('explicit isotope annotations remain prose without becoming citation evidence', () => {
  for (const token of ['[P-32 isotope]', '[I−131 radiotracer study]', '[F-18 tracer]']) {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [evidence], token);
    assert.deepEqual(traceableGapHypotheses([token], 2), [], token);
  }
  for (const token of ['[P-32]', '[P-32 isotope, P99]', '[P-32 isotope [P99]]']) {
    assert.deepEqual(traceableGapHypotheses(['Claim [P1] ' + token], 2), [], token);
  }
});

const bracketCounts = { paperCount: 2, researcherCount: 2 };
for (const token of ['［P99］', '［P1］', '﹇P99﹈', '﹇P1﹈', '[P99］', '［P99]', '［P99', '［P99, [P1]］', '﹇Researcher 99﹈', '［Ｐ９９］']) {
  test('rejects noncanonical square-bracket source: ' + token, () => {
    const evidence = 'Claim [P1] ' + token;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), []);
    assert.deepEqual(filterUnsupportedEvidenceClaims({ key_findings: [{ evidence }] }, bracketCounts).key_findings, []);
    assert.deepEqual(traceableGapHypotheses([token], 2), []);
  });
}
test('canonical source references and ordinary multilingual bracketed prose remain accepted', () => {
  for (const suffix of ['[P2]', '［sample limitation］', '﹇方法﹈', '［P-32 isotope］', '[I−131 radiotracer study]']) {
    const evidence = 'Claim [P1] ' + suffix;
    assert.deepEqual(traceableGapHypotheses([evidence], 2), [evidence]);
  }
  assert.deepEqual(traceableGapHypotheses(['［P-32 isotope］'], 2), []);
});
