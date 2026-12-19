const LIMIT = 500;

export function normalizeResearchQuestionField(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, LIMIT) : '';
}

export function buildResearchQuestionDraft({ population, intervention, comparator, outcome, timeframe, questionType = 'association' }) {
  const fields = {
    population: normalizeResearchQuestionField(population),
    intervention: normalizeResearchQuestionField(intervention),
    comparator: normalizeResearchQuestionField(comparator),
    outcome: normalizeResearchQuestionField(outcome),
    timeframe: normalizeResearchQuestionField(timeframe),
  };
  const missing = Object.entries(fields).filter(([key, value]) => key !== 'timeframe' && !value).map(([key]) => key);
  if (missing.length) {
    return { ok: false, status: 'incomplete', missing, question: '', checks: [{ id: 'required_fields', status: 'needs_review', detail: 'Population, intervention/exposure, comparator and outcome are required.' }] };
  }

  const type = ['association', 'comparison', 'prediction', 'qualitative'].includes(questionType) ? questionType : 'association';
  let question;
  if (type === 'comparison') {
    question = `In ${fields.population}${fields.timeframe ? ` over ${fields.timeframe}` : ''}, how does ${fields.intervention} compare with ${fields.comparator} for ${fields.outcome}?`;
  } else if (type === 'prediction') {
    question = `In ${fields.population}${fields.timeframe ? ` over ${fields.timeframe}` : ''}, to what extent does ${fields.intervention} predict ${fields.outcome} compared with ${fields.comparator}?`;
  } else if (type === 'qualitative') {
    question = `How do ${fields.population} experience ${fields.intervention} in relation to ${fields.outcome}${fields.timeframe ? ` over ${fields.timeframe}` : ''}?`;
  } else {
    question = `In ${fields.population}${fields.timeframe ? ` over ${fields.timeframe}` : ''}, what is the association between ${fields.intervention} and ${fields.outcome}, compared with ${fields.comparator}?`;
  }

  const checks = [
    { id: 'population', status: fields.population ? 'provided' : 'missing', detail: 'State a bounded population or unit of analysis.' },
    { id: 'exposure', status: fields.intervention ? 'provided' : 'missing', detail: 'Name the intervention or exposure precisely.' },
    { id: 'comparator', status: fields.comparator ? 'provided' : 'missing', detail: 'Specify a comparator or reference condition.' },
    { id: 'outcome', status: fields.outcome ? 'provided' : 'missing', detail: 'Define the outcome and, for quantitative work, its measurement.' },
    { id: 'timeframe', status: fields.timeframe ? 'provided' : 'recommended', detail: fields.timeframe ? 'Time horizon recorded.' : 'A timeframe is recommended but not required for every question.' },
    { id: 'design', status: 'needs_review', detail: 'A well-formed question does not select the study design or establish feasibility.' },
  ];
  return { ok: true, status: 'draft', question: question.replace(/\s+/g, ' ').trim(), fields, question_type: type, checks };
}

export function verifyResearchQuestionSave(saved, projectId, ownerId, draft) {
  return Boolean(saved?.id && String(saved.id) === String(projectId)
    && saved.user_id === ownerId
    && saved.research_question_builder?.question === draft.question
    && saved.research_question_builder?.question_type === draft.question_type);
}
