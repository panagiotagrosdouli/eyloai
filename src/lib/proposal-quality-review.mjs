import { PROPOSAL_SECTIONS, METHODOLOGY_TOPICS } from './research-proposal-studio.mjs';

/** Deterministic structural and citation-ID checks; semantic claim support remains human review. */
export function reviewProposalDraft({ sections = [], methodologyPlan = {}, papers = [], requirements = null } = {}) {
  const findings = [];
  const sectionsById = new Map(sections.map(section => [section.section_id, section]));
  const sourceById = new Map();
  const ambiguousSourceIds = new Set();
  for (const paper of papers) {
    if (typeof paper?.id !== 'string' || !paper.id || paper.id !== paper.id.trim()) continue;
    if (sourceById.has(paper.id)) ambiguousSourceIds.add(paper.id);
    else sourceById.set(paper.id, paper);
  }
  for (const id of ambiguousSourceIds) sourceById.delete(id);
  const claims = [
    ...sections.filter(section => section.status !== 'not_applicable').flatMap(section => (section.claims || []).map(claim => ({ ...claim, section_id: section.section_id }))),
    ...Object.entries(methodologyPlan).filter(([, field]) => field?.status !== 'not_applicable').flatMap(([topic, field]) => (field?.claims || []).map(claim => ({ ...claim, section_id: topic }))),
  ];
  const add = (pass, label, status, details, action) => findings.push({ pass, label, status, details, action });
  const hasContent = field => Array.isArray(field?.claims) && field.claims.some(claim => typeof claim?.text === 'string' && claim.text.trim().length > 0);
  const isIncomplete = field => !field || (field.status === 'not_applicable' ? !String(field.rationale || '').trim() : field.status !== 'drafted' || !hasContent(field));
  const missingSections = PROPOSAL_SECTIONS.filter(({ id }) => id === 'bibliography' ? !sourceById.size : isIncomplete(sectionsById.get(id))).map(({ label }) => label);
  const duplicateSections = sections.length - sectionsById.size;
  add('A', 'Required-section completeness', missingSections.length || duplicateSections ? 'needs_review' : 'passed', missingSections.length || duplicateSections ? [missingSections.length ? `Sections requiring researcher input: ${missingSections.join(', ')}.` : '', duplicateSections ? `${duplicateSections} duplicate section(s) need reconciliation.` : ''].filter(Boolean).join(' ') : 'Every required section has content or a recorded not-applicable explanation. Scientific adequacy still requires review.', 'Complete, remove or mark each section not applicable with a rationale.');

  const objectiveText = (sectionsById.get('research_objectives')?.claims || []).map(claim => claim.text || '').join(' ');
  const questionText = (sectionsById.get('research_questions')?.claims || []).map(claim => claim.text || '').join(' ');
  const stopWords = new Set(['about','after','also','among','and','are','does','for','from','how','into','is','its','more','not','of','on','or','our','the','their','this','through','to','using','what','when','which','with']);
  const terms = value => new Set(String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}[\p{L}\p{N}-]{2,}/gu)?.filter(word => !stopWords.has(word)) || []);
  const objectiveOverlap = [...terms(objectiveText)].filter(word => terms(questionText).has(word));
  add('B', 'Question and objective alignment', 'human_review_required', objectiveText && questionText ? `A lexical screen found ${objectiveOverlap.length} shared substantive term(s); this cannot establish conceptual alignment.` : 'A research question or objective needs researcher input.', 'Map each objective to one or more research questions and planned outcomes.');

  const methodGaps = METHODOLOGY_TOPICS.filter(({ id }) => isIncomplete(methodologyPlan[id])).map(({ label }) => label);
  add('C', 'Methodological coherence', methodGaps.length ? 'needs_review' : 'human_review_required', methodGaps.length ? `Methodology topics requiring input: ${methodGaps.join(', ')}.` : 'Automated checks cannot establish whether the design, sampling, measures and analysis answer the questions.', 'Trace every question and objective through design, sampling, measures, analysis and planned interpretation.');

  const malformedReferenceLists = claims.filter(claim => claim.source_ids != null && !Array.isArray(claim.source_ids)).length;
  const references = claim => Array.isArray(claim.source_ids) ? claim.source_ids : [];
  const unresolvedCitations = claims.flatMap(claim => references(claim).filter(id => typeof id !== 'string' || !sourceById.has(id)));
  const weakIdentityRecords = [...sourceById.values()].filter(paper => ![paper.source_id, paper.doi, paper.url].some(value => typeof value === 'string' && value.trim()));
  const citationIssues = [
    unresolvedCitations.length ? `${unresolvedCitations.length} citation reference(s) do not resolve to selected project records.` : '',
    ambiguousSourceIds.size ? `${ambiguousSourceIds.size} selected source ID(s) are ambiguous because records are duplicated.` : '',
    malformedReferenceLists ? `${malformedReferenceLists} claim(s) have malformed citation lists.` : '',
    weakIdentityRecords.length ? `${weakIdentityRecords.length} selected record(s) lack a stable source identifier, DOI or URL.` : '',
  ].filter(Boolean);
  add('D', 'Citation identity', citationIssues.length ? 'failed' : 'passed', citationIssues.join(' ') || 'Citation IDs resolve to selected project records with an available identity field. This does not validate bibliographic correctness or evidence support.', 'Verify each source identity against its publisher or a trusted registry.');

  const evidenceClaims = claims.filter(claim => ['source_fact', 'interpretation', 'finding', 'conclusion'].includes(String(claim.kind || '').toLowerCase()));
  const unsupportedEvidenceLabels = evidenceClaims.filter(claim => !references(claim).some(id => typeof id === 'string' && sourceById.has(id)));
  add('E', 'Evidence and source support', unsupportedEvidenceLabels.length ? 'needs_review' : 'human_review_required', `${evidenceClaims.length} source-sensitive claim(s) were classified; ${unsupportedEvidenceLabels.length} have no resolved source ID. A linked citation does not show that it supports a claim.`, 'Check each original source for the claim, context, population, result and limitation; link evidence or rewrite unsupported statements.');

  const timeline = sectionsById.get('research_timeline')?.claims || [];
  const dateTokens = timeline.flatMap(claim => String(claim.text || '').match(/\b(?:20\d{2}|\d{1,2}\s+months?|Q[1-4])\b/gi) || []);
  const negationPattern = /\b(no|not|never|without|increase|decrease|improve|worsen|effective|ineffective|significant|non-significant)\b/i;
  const contradictionCandidates = claims.slice(0, 200).map(claim => ({ text: String(claim.text || '').slice(0, 4000), terms: terms(String(claim.text || '').slice(0, 4000)) }));
  const negative = text => /\b(no|not|never|without|decrease|worsen|ineffective|non-significant)\b/i.test(text);
  const potentialContradiction = contradictionCandidates.some((left, index) => {
    if (!negationPattern.test(left.text)) return false;
    return contradictionCandidates.slice(index + 1).some(right => {
      if (!negationPattern.test(right.text) || negative(left.text) === negative(right.text)) return false;
      let shared = 0;
      for (const word of left.terms) if (right.terms.has(word) && ++shared >= 3) return true;
      return false;
    });
  });
  const limitedScreen = claims.length > 200 || claims.some(claim => String(claim.text || '').length > 4000);
  add('F', 'Internal consistency', potentialContradiction || dateTokens.length || limitedScreen ? 'needs_review' : 'human_review_required', [
    potentialContradiction ? 'A lexical screen found overlapping claims with opposing polarity markers.' : 'No simple contradiction rule fired; this does not show the proposal is internally consistent.',
    dateTokens.length ? 'Timeline dates or durations need comparison with the full plan and any funding call.' : '',
    limitedScreen ? 'The lexical screen was limited to the first 200 claims and 4,000 characters per claim; remaining content was not screened.' : '',
  ].filter(Boolean).join(' '), 'Compare claims, populations, outcomes, quantities, dates and assumptions across sections.');

  const ethicsMissing = isIncomplete(sectionsById.get('ethical_considerations'));
  const dataManagementMissing = isIncomplete(sectionsById.get('data_management_reproducibility'));
  const reproducibilityMissing = isIncomplete(sectionsById.get('reproducibility'));
  add('G', 'Ethics and reproducibility', ethicsMissing || dataManagementMissing || reproducibilityMissing ? 'needs_review' : 'human_review_required', `Ethics section ${ethicsMissing ? 'needs input' : 'is present'}; data management section ${dataManagementMissing ? 'needs input' : 'is present'}; reproducibility section ${reproducibilityMissing ? 'needs input' : 'is present'}. Presence does not establish adequacy or approval.`, 'Review consent, risk, inclusion, privacy, data access, preregistration, materials, analysis code and retention as applicable.');
  add('H', 'Conclusions and uncertainty', 'human_review_required', 'Automated classification cannot establish whether conclusions exceed the evidence, design or available source text.', 'Check each conclusion against cited results, uncertainty, study design and limitations.');
  add('I', 'Language and presentation', 'human_review_required', 'Review clarity, academic style, discipline terminology, factual meaning and accessibility.', 'Edit for the target audience while preserving uncertainty and limitations.');
  add('J', 'Funding-call requirements', requirements ? 'needs_review' : 'not_applicable', requirements ? 'Compare each documented requirement and its provenance with the draft; ambiguous requirements need researcher confirmation.' : 'No official funding call was supplied; no compliance assessment was performed.', 'Use the official call text and confirm eligibility, format, limits, dates and annexes.');
  return findings;
}
