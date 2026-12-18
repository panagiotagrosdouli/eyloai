// Proposal purpose is separate from study approach and official call eligibility.
const academic = 'academic_proposal';
const grant = 'grant_proposal';
export const PROPOSAL_PURPOSES = Object.freeze([
  ['undergraduate_research','Undergraduate research proposal',academic,'Scope to the learner’s level and supervision; identify feasibility and training needs.'],
  ['bachelor_thesis','Bachelor’s thesis proposal',academic,'Define a feasible thesis question, supervision needs and deliverables.'],
  ['master_thesis','Master’s thesis proposal',academic,'Prioritize a feasible independent investigation, methodology and thesis milestones.'],
  ['doctoral_research','Doctoral research proposal',academic,'Develop candidate original contributions, a defensible methodology and multi-year planning.'],
  ['phd_application','PhD application proposal',academic,'Explain proposed research and applicant fit using supplied facts; do not invent supervisor commitments.'],
  ['postdoctoral','Postdoctoral proposal',academic,'Describe proposed research independence, training and host resources only where documented.'],
  ['academic_research','Academic research proposal',academic,'Prioritize scientific questions, research design and evidence limitations.'],
  ['laboratory_research','Laboratory research proposal',academic,'Detail proposed protocols, controls, resources and safety requirements as applicable.'],
  ['clinical_protocol','Clinical research protocol',academic,'Identify study setting, eligibility, endpoints, consent, safety and analysis needs; never imply ethics approval.'],
  ['computational_research','Computational research proposal',academic,'Specify proposed algorithms, benchmarks, compute assumptions and reproducibility.'],
  ['industrial_rd','Industrial R&D proposal',academic,'Describe technical objectives, validation, constraints and feasibility without inventing commitments.'],
  ['institutional_research','Institutional research proposal',academic,'Document proposed governance, roles and institutional resources only where supplied.'],
  ['interdisciplinary_research','Interdisciplinary research proposal',academic,'Explain integration of disciplinary methods, evidence and responsibilities.'],
  ['national_grant','National research grant',grant,'Use the supplied official call requirements, never generic assumptions about a national program.'],
  ['european_grant','European research grant',grant,'Use only supplied call-specific evaluation, eligibility and implementation requirements.'],
  ['international_grant','International research grant',grant,'Ground eligibility, partner roles, obligations and scope in the supplied call.'],
  ['fellowship','Fellowship application',grant,'Distinguish documented applicant experience, training objectives and call-specific requirements.'],
  ['scholarship','Scholarship application',grant,'Use only documented applicant details and supplied scholarship requirements.'],
  ['innovation','Innovation proposal',academic,'Describe proposed innovation, validation, risks and candidate impact without asserting novelty.'],
  ['commercialization','Research commercialization proposal',academic,'Describe proposed translation, validation and commercialization assumptions; do not invent market evidence or patent rights.'],
  ['technology_development','Technology development proposal',academic,'Identify proposed technical milestones, performance criteria and validation needs.'],
].map(([id,label,mode,guidance])=>Object.freeze({id,label,mode,guidance})));

export function proposalPurposesForMode(mode) {
  return PROPOSAL_PURPOSES.filter(item=>item.mode===mode);
}

export function isProposalPurposeForMode(id,mode) {
  return id==='unspecified' || PROPOSAL_PURPOSES.some(item=>item.id===id&&item.mode===mode);
}

export function proposalPurposeLabel(id) {
  return PROPOSAL_PURPOSES.find(item=>item.id===id)?.label || 'Not specified';
}

export function proposalPurposeGuidance(id) {
  const match=PROPOSAL_PURPOSES.find(item=>item.id===id);
  return match ? match.label + '. ' + match.guidance + ' This is contextual guidance, not an official template or eligibility determination. Follow supplied institutional or call requirements.' : 'General proposal; target purpose not specified. Do not invent institutional or call requirements.';
}
