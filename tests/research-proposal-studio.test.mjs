import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bibliographyForProposal,
  buildResearchProposalPrompt,
  exportResearchProposalMarkdown,
  hasProposalSaveReceipt, hasCurrentProposalReview, PROPOSAL_REVIEW_SCHEMA_KEY,
  METHODOLOGY_TOPICS,
  PROPOSAL_CLAIM_KINDS,
  PROPOSAL_SECTIONS,
  projectLinkedProposalPapers,
  proposalErrorMessage,
  RESEARCH_PROPOSAL_SCHEMA,
  stableProposalStringify,
  validateResearchProposalDraft,
} from '../src/lib/research-proposal-studio.mjs';

const papers = [
  { id: 'paper-a', project_id: 'project-1', title: 'Study A', authors: 'A. Author', year: 2024, source: 'Journal', summary: 'Abstract A', doi: '10.1234/test-a', url: 'https://doi.org/10.1234/test-a' },
  { id: 'paper-b', project_id: 'project-1', title: 'Study B', authors: 'B. Author', year: 2023, source: 'Journal', summary: 'Abstract B', url: 'https://example.org/b' },
  { id: 'private-paper', project_id: 'project-2', title: 'Other project source', authors: 'C. Author', year: 2022 },
];

function validProposal(sourceId = 'paper-a') {
  return {
    sections: PROPOSAL_SECTIONS.map(section => ({
      section_id: section.id,
      status: section.id === 'hypotheses' ? 'not_applicable' : section.id === 'data_analysis_plan' ? 'needs_input' : 'drafted',
      claims: section.id === 'background' ? [{ heading: 'Available evidence', text: 'The selected abstract reports the study topic.', kind: 'source_fact', source_ids: [sourceId] }]
        : section.id === 'research_title' ? [{ heading: 'Working title', text: 'A proposed study of the selected question.', kind: 'proposal', source_ids: [] }]
          : [],
    })),
    methodology_plan: Object.fromEntries(METHODOLOGY_TOPICS.map(topic => [topic.id, { status: 'needs_input', claims: [] }])),
  };
}

test('proposal authorization includes only papers linked to the current project', () => {
  assert.deepEqual(projectLinkedProposalPapers(papers, 'project-1').map(paper => paper.id), ['paper-a', 'paper-b']);
});

test('proposal schema requires all sections, methodology topics and typed, traceable claims', () => {
  assert.deepEqual(RESEARCH_PROPOSAL_SCHEMA.required, ['sections', 'methodology_plan']);
  assert.equal(PROPOSAL_SECTIONS.length, 65);
  assert.equal(Object.keys(RESEARCH_PROPOSAL_SCHEMA.properties.methodology_plan.properties).length, METHODOLOGY_TOPICS.length);
  assert.deepEqual(PROPOSAL_CLAIM_KINDS, ['source_fact', 'interpretation', 'proposal', 'open_question']);
  const checked = validateResearchProposalDraft(validProposal(), [papers[0]]);
  assert.equal(checked.sections.length, 65);
  assert.deepEqual(Object.keys(checked.methodology_plan), METHODOLOGY_TOPICS.map(topic => topic.id));
});

test('unknown, unselected and cross-project source identifiers fail closed', () => {
  assert.throws(() => validateResearchProposalDraft(validProposal('invented-paper'), [papers[0]]), /not selected/);
  assert.throws(() => validateResearchProposalDraft(validProposal('paper-b'), [papers[0]]), /not selected/);
  assert.deepEqual(bibliographyForProposal(projectLinkedProposalPapers(papers, 'project-1'), ['paper-a', 'private-paper']).map(source => source.id), ['paper-a']);
});

test('bibliography keeps only well-formed DOI values from saved source metadata', () => {
  const records = [
    { ...papers[0], doi: 'https://doi.org/10.1234/test-a' },
    { ...papers[1], doi: 'javascript:alert(1)' },
  ];
  assert.deepEqual(bibliographyForProposal(records, ['paper-a', 'paper-b']).map(source => source.doi), ['10.1234/test-a', '']);
});

test('source facts and interpretations cannot omit citations and bibliography cannot be AI-authored', () => {
  const uncited = validProposal();
  uncited.sections.find(section => section.section_id === 'background').claims[0].source_ids = [];
  assert.throws(() => validateResearchProposalDraft(uncited, [papers[0]]), /without a citation/);
  const inventedReference = validProposal();
  inventedReference.sections.find(section => section.section_id === 'bibliography').claims.push({ heading: 'Citation', text: 'Invented reference', kind: 'source_fact', source_ids: ['paper-a'] });
  assert.throws(() => validateResearchProposalDraft(inventedReference, [papers[0]]), /must not create bibliography/);
});

test('incomplete sections and invalid applicability combinations are rejected', () => {
  const missing = validProposal(); missing.sections.pop();
  assert.throws(() => validateResearchProposalDraft(missing, [papers[0]]), /omitted a required/);
  const contradictory = validProposal();
  contradictory.sections.find(section => section.section_id === 'background').status = 'not_applicable';
  assert.throws(() => validateResearchProposalDraft(contradictory, [papers[0]]), /inapplicable proposal section/);
  const missingMethod = validProposal(); delete missingMethod.methodology_plan.reproducibility;
  assert.throws(() => validateResearchProposalDraft(missingMethod, [papers[0]]), /incomplete proposal structure/);
});

test('prompt sends only explicitly selected project outputs and available abstracts', () => {
  const prompt = buildResearchProposalPrompt({
    question: 'Does intervention A improve outcome B?', researchType: 'quantitative', papers: [papers[0]],
    project: { id: 'project-1', title: 'Project', goal: 'Measure outcome B', description: 'Authorized project context', private_note: 'Must not be sent' },
    evidenceMatrix: { research_question: 'Question from matrix', ai_draft: { rows: [{ paper_id: 'paper-a', findings: 'Selected finding' }, { paper_id: 'paper-b', findings: 'Unselected row' }] }, annotations: { 'paper-a': { findings: 'Researcher note' } } },
    literatureReview: { research_question: 'Question from review', edited_sections: [{ section_id: 'background', claims: [{ text: 'Reviewed evidence', source_ids: ['paper-a'] }] }] },
    contextSelection: { project_objectives: true, evidence_matrix: true, literature_review: false, researcher_notes: true },
    discipline: 'Public health', purpose: 'doctoral', language: 'Greek',
  });
  assert.match(prompt, /Measure outcome B/);
  assert.match(prompt, /Question from matrix/);
  assert.match(prompt, /Selected finding/);
  assert.match(prompt, /Researcher note/);
  assert.doesNotMatch(prompt, /Question from review/);
  assert.doesNotMatch(prompt, /Unselected row/);
  assert.doesNotMatch(prompt, /Must not be sent/);
  assert.match(prompt, /never a completed or approved study/);
  assert.match(prompt, /bibliography section and its claims must always be empty/);
  assert.match(prompt, /DISCIPLINE\nPublic health/);
  assert.match(prompt, /PROPOSAL PURPOSE\ndoctoral/);
  assert.match(prompt, /OUTPUT LANGUAGE\nGreek/);
});

test('save receipt compares the complete private project artifact independent of key order', () => {
  const proposal = { research_question: 'Question', edited_sections: [], updated_at: 'now' };
  const reordered = { updated_at: 'now', edited_sections: [], research_question: 'Question' };
  assert.equal(hasProposalSaveReceipt({ id: 'project-1', research_proposal: reordered }, 'project-1', proposal), true);
  assert.equal(hasProposalSaveReceipt({ id: 'project-2', research_proposal: proposal }, 'project-1', proposal), false);
  assert.notEqual(stableProposalStringify({ a: 1, b: 2 }), stableProposalStringify({ a: 1, b: 3 }));
});

test('provider failures and cancellation are mapped to safe actionable messages', () => {
  assert.match(proposalErrorMessage({ status: 429, retryAfterSeconds: 10 }), /10 seconds/);
  assert.match(proposalErrorMessage({ status: 504 }), /timed out/);
  assert.match(proposalErrorMessage({ name: 'AbortError' }), /cancelled/);
  assert.doesNotMatch(proposalErrorMessage(new Error('provider secret token')), /secret token/);
});

test('Markdown export retains real selected citations, labels proposed methods and excludes invented sources', () => {
  const checked = validateResearchProposalDraft(validProposal(), [papers[0]]);
  const bibliography = bibliographyForProposal(papers, ['paper-a']);
  const markdown = exportResearchProposalMarkdown({
    question: 'Question', researchType: 'quantitative', sections: checked.sections,
    methodologyPlan: checked.methodology_plan, bibliography,
  });
  assert.match(markdown, /A proposed study/);
  assert.match(markdown, /Source fact · EYRA draft/);
  assert.match(markdown, /10\.1234\/test-a/);
  assert.match(markdown, /editable scientific draft/i);
  assert.doesNotMatch(markdown, /Other project source/);
  assert.doesNotMatch(markdown, /javascript:/i);
});

test('marking a section or methodology topic not applicable suppresses its preserved text in export', () => {
  const checked = validateResearchProposalDraft(validProposal(), [papers[0]]);
  const sections = checked.sections.map(section => section.section_id === 'background'
    ? { ...section, status: 'not_applicable', claims: [{ heading: 'Preserved', text: 'Hidden until status changes', kind: 'proposal', source_ids: [] }] }
    : section);
  const methodologyPlan = { ...checked.methodology_plan, approach: { status: 'not_applicable', claims: [{ heading: '', text: 'Hidden proposed approach', kind: 'proposal', source_ids: [] }] } };
  const markdown = exportResearchProposalMarkdown({ question: 'Question', researchType: 'other', sections, methodologyPlan, bibliography: [] });
  assert.doesNotMatch(markdown, /Hidden until status changes|Hidden proposed approach/);
});

test('proposal rejects coerced, empty and sparse citation identifiers in sections and methodology', () => {
  const selected = [{ id: '42' }, { id: 'paper-a' }];
  const invalid = [[42], [['42']], [true], [null], [''], ['   '], Array(1)];
  for (const ids of invalid) {
    const sectionDraft = validProposal();
    sectionDraft.sections.find(section => section.section_id === 'background').claims[0].source_ids = ids;
    assert.throws(() => validateResearchProposalDraft(sectionDraft, selected), /invalid source identifier/);
    const methodDraft = validProposal();
    methodDraft.methodology_plan.approach = {
      status: 'drafted',
      claims: [{ heading: 'Method', text: 'Proposed method', kind: 'proposal', source_ids: ids }],
    };
    assert.throws(() => validateResearchProposalDraft(methodDraft, selected), /invalid source identifier/);
  }
  assert.deepEqual(validateResearchProposalDraft(validProposal('42'), [{ id: 42 }])
    .sections.find(section => section.section_id === 'background').claims[0].source_ids, ['42']);
});

test('missing or malformed selected record IDs cannot authorize generated citations', () => {
  for (const [id, record] of [['undefined', {}], ['null', { id: null }], ['true', { id: true }], ['42', { id: ['42'] }], ['NaN', { id: NaN }]]) {
    assert.throws(() => validateResearchProposalDraft(validProposal(id), [record]), /not selected/);
  }
});

test('sparse claim lists fail validation rather than surviving as missing statements', () => {
  const sectionDraft = validProposal();
  sectionDraft.sections.find(section => section.section_id === 'background').claims = Array(1);
  assert.throws(() => validateResearchProposalDraft(sectionDraft, [papers[0]]), /invalid statement/);
  const methodDraft = validProposal();
  methodDraft.methodology_plan.approach = { status: 'drafted', claims: Array(1) };
  assert.throws(() => validateResearchProposalDraft(methodDraft, [papers[0]]), /invalid statement/);
});

const original23SectionIds = ["research_title","abstract","background","problem_statement","research_gap","scientific_rationale","research_objectives","research_questions","hypotheses","literature_context","conceptual_framework","research_methodology","study_design","sampling_and_data_sources","data_collection","data_analysis_plan","ethical_considerations","data_management_reproducibility","expected_contributions","research_limitations","risk_management","research_timeline","bibliography"];
const previous35SectionIds = ["research_title","abstract","background","problem_statement","research_gap","scientific_rationale","research_objectives","research_questions","hypotheses","literature_context","theoretical_framework","conceptual_framework","research_methodology","study_design","sampling_and_data_sources","sample_size_justification","variables_and_instruments","data_collection","data_analysis_plan","validation_methods","ethical_considerations","data_management_reproducibility","reproducibility","expected_contributions","research_limitations","risk_management","research_timeline","budget","work_packages","deliverables","milestones","impact","dissemination","bibliography","appendices"];
const master65SectionIds = ["research_title","applicant_details","institutional_information","abstract","executive_summary","keywords","introduction","background","problem_statement","literature_context","state_of_the_art","research_gap","scientific_rationale","research_novelty","research_aim","research_objectives","research_questions","hypotheses","theoretical_framework","conceptual_framework","research_methodology","study_design","study_setting","study_population","sampling_and_data_sources","sample_size_justification","recruitment","variables_and_instruments","measurement_instruments","data_collection","experimental_procedures","data_analysis_plan","qualitative_analysis_plan","validation_methods","quality_assurance","ethical_considerations","consent","privacy","data_management_reproducibility","open_science","reproducibility","expected_contributions","impact","societal_impact","economic_impact","innovation_potential","research_limitations","risk_management","mitigation_measures","research_resources","project_organization","team_responsibilities","work_packages","deliverables","milestones","research_timeline","budget","budget_justification","dissemination","communication","exploitation","sustainability","bibliography","appendices","supporting_documents"];

test('expanded proposal requires all 65 unique sections and retains both historical catalogs', () => {
  const ids = PROPOSAL_SECTIONS.map(section => section.id);
  assert.deepEqual(ids, master65SectionIds);
  assert.equal(new Set(ids).size, 65);
  for (const prior of [original23SectionIds, previous35SectionIds]) {
    assert.ok(prior.every(id => ids.includes(id)));
    const draft = validProposal();
    draft.sections = draft.sections.filter(section => prior.includes(section.section_id));
    assert.equal(draft.sections.length, prior.length);
    assert.throws(() => validateResearchProposalDraft(draft, [papers[0]]), /omitted a required/);
  }
  assert.deepEqual(RESEARCH_PROPOSAL_SCHEMA.properties.sections.items.properties.section_id.enum, ids);
});

test('legacy 23 and 35 section exports retain saved combined text without inventing split content', () => {
  for (const prior of [original23SectionIds, previous35SectionIds]) {
    const legacy = validProposal().sections.filter(section => prior.includes(section.section_id));
    legacy.find(section => section.section_id === 'conceptual_framework').claims = [
      { heading: '', text: 'Original researcher framework', kind: 'proposal', source_ids: [], origin: 'researcher' }
    ];
    legacy.find(section => section.section_id === 'sampling_and_data_sources').claims = [
      { heading: '', text: 'Original combined sampling and population note', kind: 'proposal', source_ids: [], origin: 'researcher' }
    ];
    const markdown = exportResearchProposalMarkdown({ question: 'Legacy question', researchType: 'other', sections: legacy, methodologyPlan: validProposal().methodology_plan, bibliography: [] });
    assert.match(markdown, /Original researcher framework/);
    assert.equal(markdown.split('Original combined sampling and population note').length, 2);
    for (const definition of PROPOSAL_SECTIONS.filter(section => !prior.includes(section.id))) {
      assert.ok(markdown.includes('## ' + definition.label + '\n\n_Requires researcher input._'), definition.id);
    }
    assert.equal(legacy.length, prior.length);
  }
});

test('proposal prompt distinguishes general template from official requirements and leaves unknown applicant facts unresolved', () => {
  const prompt = buildResearchProposalPrompt({ question: 'Question', researchType: 'other', papers: [] });
  assert.match(prompt, /not an official institution or funding-call checklist/);
  assert.match(prompt, /Do not invent applicant names, affiliations/);
  assert.match(prompt, /leave those sections as needs_input/);
});

test('export approval is valid only for the current proposal contract and exact revision', () => {
  const review = {approved:true, scope:'export', draft_revision:4, schema_key:PROPOSAL_REVIEW_SCHEMA_KEY};
  assert.equal(hasCurrentProposalReview(review,4),true);
  assert.equal(JSON.parse(PROPOSAL_REVIEW_SCHEMA_KEY).sections.length,65);
  for (const old of [{...review,schema_key:undefined},{...review,schema_key:'legacy-23'},{...review,scope:'preview'},{...review,draft_revision:'4'},{...review,approved:false},null]) assert.equal(hasCurrentProposalReview(old,4),false);
  const legacy35 = JSON.stringify({ ...JSON.parse(PROPOSAL_REVIEW_SCHEMA_KEY), sections: previous35SectionIds.map(id => [id, PROPOSAL_SECTIONS.find(section => section.id === id).label]) });
  assert.equal(hasCurrentProposalReview({...review,schema_key:legacy35},4),false);
  assert.equal(hasCurrentProposalReview(review,5),false);
  assert.equal(hasCurrentProposalReview({...review,draft_revision:-1},-1),false);
});
