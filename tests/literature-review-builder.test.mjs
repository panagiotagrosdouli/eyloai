import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LITERATURE_REVIEW_SECTIONS,
  bibliographyForSelectedPapers,
  buildLiteratureReviewPrompt,
  exportLiteratureReviewMarkdown,
  hasLiteratureReviewSaveReceipt,
  projectLinkedPapers,
  validateLiteratureReviewDraft, assertLiteratureReviewSources, literatureReviewContextMatches,
} from '../src/lib/literature-review-builder.mjs';

const component = readFileSync(new URL('../src/components/projects/LiteratureReviewBuilder.jsx', import.meta.url), 'utf8');

const papers = [
  { id: 'paper-a', project_id: 'project-1', title: 'Study A', authors: 'A. Author', year: 2024, source: 'Journal', summary: 'Abstract A', doi: '10.1234/test-a', url: 'https://example.org/a' },
  { id: 'paper-b', project_id: 'project-1', title: 'Study B', authors: 'B. Author', year: 2023, source: 'Journal', summary: '', doi: '', url: '' },
  { id: 'paper-private', project_id: 'project-2', title: 'Other project', authors: 'C. Author', year: 2022 },
];

function validDraft(sourceId = 'paper-a') {
  return { sections: LITERATURE_REVIEW_SECTIONS.map((section, index) => ({
    section_id: section.id,
    claims: index === 0 ? [{ heading: '', text: 'Supported background.', source_ids: [sourceId] }] : [],
  })) };
}

test('project source selection excludes records linked to another project', () => {
  assert.deepEqual(projectLinkedPapers(papers, 'project-1').map(paper => paper.id), ['paper-a', 'paper-b']);
});

test('review validation requires every section and only selected real source identifiers', () => {
  const checked = validateLiteratureReviewDraft(validDraft(), [papers[0]]);
  assert.equal(checked.length, LITERATURE_REVIEW_SECTIONS.length);
  assert.deepEqual(checked[0].claims[0].source_ids, ['paper-a']);
  assert.throws(() => validateLiteratureReviewDraft(validDraft('invented-id'), [papers[0]]), /not selected/);
  assert.throws(() => validateLiteratureReviewDraft({ sections: validDraft().sections.slice(1) }, [papers[0]]), /every required/);
  const extraProperty = validDraft();
  extraProperty.sections[0].claims[0].fabricated_doi = '10.9999/not-real';
  assert.throws(() => validateLiteratureReviewDraft(extraProperty, [papers[0]]), /text and linked sources/);
});

test('every factual claim must carry source provenance', () => {
  const draft = validDraft();
  draft.sections[0].claims[0].source_ids = [];
  assert.throws(() => validateLiteratureReviewDraft(draft, [papers[0]]), /include text and linked sources/);
});

test('EYRA prompt uses selected abstract metadata and limits review scope', () => {
  const prompt = buildLiteratureReviewPrompt({ question: 'Does intervention A improve outcome B?', searchScope: 'English, 2018–2025', papers: [papers[0]] });
  assert.match(prompt, /not be described as one/);
  assert.match(prompt, /English, 2018–2025/);
  assert.match(prompt, /Abstract A/);
  assert.match(prompt, /paper-a/);
  assert.doesNotMatch(prompt, /10\.1234\/test-a/);
});

test('bibliography is assembled from stored metadata, never EYRA output', () => {
  const bibliography = bibliographyForSelectedPapers(projectLinkedPapers(papers, 'project-1'), ['paper-a', 'paper-private']);
  assert.deepEqual(bibliography.map(source => source.id), ['paper-a']);
  assert.equal(bibliography[0].doi, '10.1234/test-a');
});

test('save receipt requires the exact returned project artifact', () => {
  const review = { research_question: 'Q', edited_sections: [] };
  assert.equal(hasLiteratureReviewSaveReceipt({ id: 'project-1', literature_review: review }, 'project-1', review), true);
  assert.equal(hasLiteratureReviewSaveReceipt({ id: 'project-2', literature_review: review }, 'project-1', review), false);
  assert.equal(hasLiteratureReviewSaveReceipt({ id: 'project-1', literature_review: { research_question: 'Q' } }, 'project-1', review), false);
});

test('Markdown export contains only known bibliography links and marks preliminary scope', () => {
  const sections = validateLiteratureReviewDraft(validDraft(), [papers[0]]);
  const markdown = exportLiteratureReviewMarkdown({ question: 'Question', searchScope: 'Specified search', sections, bibliography: bibliographyForSelectedPapers(papers, ['paper-a']) });
  assert.match(markdown, /not a systematic review/i);
  assert.match(markdown, /Study A/);
  assert.match(markdown, /https:\/\/example\.org\/a/);
  assert.doesNotMatch(markdown, /javascript:/i);
});

test('Markdown export neutralizes provider and EYRA markup in prose and citation labels', () => {
  const untrusted = {
    ...papers[0],
    authors: 'Researcher](https://attacker.example)',
    title: '<script>alert(1)</script> [fake](javascript:alert(1))',
    url: 'javascript:alert(1)',
    doi: 'not-a-doi',
  };
  const sections = validateLiteratureReviewDraft({
    sections: LITERATURE_REVIEW_SECTIONS.map((section, index) => ({
      section_id: section.id,
      claims: index === 0 ? [{
        heading: '[heading](javascript:alert(1))',
        text: 'Claim <img src=x onerror=alert(1)> [click](javascript:alert(1))',
        source_ids: [untrusted.id],
      }] : [],
    })),
  }, [untrusted]);
  const markdown = exportLiteratureReviewMarkdown({
    question: '<script>question</script>',
    searchScope: 'scope [link](javascript:alert(1))',
    sections,
    bibliography: bibliographyForSelectedPapers([untrusted], [untrusted.id]),
  });

  assert.doesNotMatch(markdown, /<script|<img/i);
  assert.doesNotMatch(markdown, /\]\(javascript:/i);
  assert.doesNotMatch(markdown, /\]\(https:\/\/attacker\.example/);
  assert.match(markdown, /&lt;script&gt;/i);
  assert.ok(markdown.includes('Researcher\\]\\(https://attacker\\.example'));
});

test('project changes cancel pending Literature Review generation and stale drafts are ignored', () => {
  assert.match(component, /generationControllerRef\.current\?\.abort\(\)/);
  assert.match(component, /signal: controller\.signal/);
  assert.match(component, /controller\.signal\.aborted \|\| generationControllerRef\.current !== controller/);
  assert.match(component, /generationControllerRef\.current = null;\s+activeController\?\.abort\(\)/);
});

test('retained review sources cannot silently disappear from the loaded project', () => {
  const sections=validDraft().sections;
  const state={selectedIds:['paper-a'],sections,aiDraft:sections,aiDraftMeta:{selected_paper_ids:['paper-a']},papers:[papers[0]]};
  assert.doesNotThrow(()=>assertLiteratureReviewSources(state));
  assert.throws(()=>assertLiteratureReviewSources({...state,papers:[]}),/not loaded/);
  assert.throws(()=>assertLiteratureReviewSources({...state,selectedIds:[]}),/not selected/);
  assert.throws(()=>assertLiteratureReviewSources({...state,aiDraftMeta:{selected_paper_ids:['paper-b']}}),/not loaded/);
});
test('review claim fields and AI context remain bounded and exact', () => {
  const oversized=validDraft(); oversized.sections[0].claims[0].text='x'.repeat(6001);
  assert.throws(()=>validateLiteratureReviewDraft(oversized,[papers[0]]),/text and linked sources/);
  const coerced=validDraft(); coerced.sections[0].claims[0].source_ids=[1];
  assert.throws(()=>validateLiteratureReviewDraft(coerced,[papers[0]]),/text and linked sources/);
  assert.throws(()=>buildLiteratureReviewPrompt({question:'Q',searchScope:'',papers:Array(21).fill(papers[0])}),/1 to 20/);
  const meta={research_question:'Q',search_scope:'Scope',selected_paper_ids:['paper-a','paper-b']};
  assert.equal(literatureReviewContextMatches(meta,' Q ','Scope',['paper-b','paper-a']),true);
  assert.equal(literatureReviewContextMatches(meta,'Changed','Scope',['paper-a','paper-b']),false);
  assert.equal(literatureReviewContextMatches(meta,'Q','Scope',['paper-a']),false);
  assert.match(component,/expected_user_id: ownerId/);
  assert.match(component,/updateIfUnchanged\(project.id, \{ literature_review: review \}, baseVersion, ownerId\)/);
  assert.match(component,/exportOperation.current !== operation/);
});
