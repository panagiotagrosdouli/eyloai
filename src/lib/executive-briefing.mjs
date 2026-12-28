import { normalizeNote, verifyNoteSaveReceipt } from './notes-domain.mjs';

const MAX_ITEMS = 10;

function text(value, maxLength = 1200) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function items(value, limit = MAX_ITEMS) {
  return Array.isArray(value) ? value.slice(0, limit).filter(item => item && typeof item === 'object' && !Array.isArray(item)) : [];
}

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
}

function indexedSource(sourceId, prefix, sourceList) {
  if (typeof sourceId !== 'string') return null;
  const match = sourceId.match(new RegExp(`^${prefix}([1-9][0-9]?)$`));
  if (!match) return null;
  return sourceList[Number(match[1]) - 1] || null;
}

/**
 * Produce a useful, transparent briefing when the AI provider is unavailable.
 * This uses only records already retrieved for the workspace and never invents
 * strategic claims, deadlines, scores, or research facts.
 */
export function buildDeterministicExecutiveBriefing({ user = {}, projects = [], papers = [], funding = [], generatedAt = new Date().toISOString() } = {}) {
  const liveProjects = Array.isArray(projects) ? projects.slice(0, MAX_ITEMS) : [];
  const livePapers = Array.isArray(papers) ? papers.slice(0, MAX_ITEMS) : [];
  const liveFunding = Array.isArray(funding) ? funding.slice(0, MAX_ITEMS) : [];
  const firstProject = liveProjects[0];
  const projectTitle = text(firstProject?.title, 240);
  const projectGoal = text(firstProject?.goal, 700);
  const activeProjects = liveProjects.filter(project => !['completed', 'paused'].includes(String(project?.status || '').toLowerCase())).length;
  const weeklyFocus = projectTitle
    ? `Review the next milestone for “${projectTitle}”${projectGoal ? ` and keep its goal visible: ${projectGoal}` : '.'}`
    : 'Create one focused research project with a clear question, evidence source, and next milestone.';

  const topOpportunities = projectTitle
    ? liveProjects.slice(0, 3).map(project => ({
      title: text(project.title, 240),
      reason: text(project.goal, 800) || 'Review the project goal and define its next measurable milestone.',
      urgency: String(project.status || '').toLowerCase() === 'paused' ? 'Review paused project' : 'Next workspace review',
    })).filter(item => item.title && item.reason)
    : [{
      title: 'Create a focused research project',
      reason: 'A project record gives EYLO a concrete context for evidence, decisions, and next actions.',
      urgency: 'Start in the workspace',
    }];

  const criticalRisks = [];
  if (!liveProjects.length) criticalRisks.push({
    risk: 'No research project is recorded in this workspace.',
    mitigation: 'Create a project with a research question and one next milestone.',
  });
  if (!livePapers.length) criticalRisks.push({
    risk: 'No live scholarly records were available for this briefing.',
    mitigation: 'Run a focused discovery search and verify the returned sources before acting.',
  });
  if (!liveFunding.length) criticalRisks.push({
    risk: 'No official funding records were available for this briefing.',
    mitigation: 'Search current calls directly and verify eligibility and deadlines on the official source.',
  });

  const priorityActions = projectTitle
    ? liveProjects.slice(0, 3).map(project => ({
      action: `Review the next milestone for “${text(project.title, 240)}”.`,
      deadline: 'Next workspace review',
      impact: 'Keeps the project evidence-linked and actionable.',
    }))
    : [{
      action: 'Create a focused research project and define its first milestone.',
      deadline: 'When ready',
      impact: 'Creates the context EYRA needs for future planning.',
    }];

  return normalizeExecutiveBriefing({
    strategic_summary: `${text(user && typeof user === 'object' && 'full_name' in user ? user.full_name : '', 120) || 'This workspace'} has ${activeProjects} active project${activeProjects === 1 ? '' : 's'}, ${livePapers.length} live paper record${livePapers.length === 1 ? '' : 's'}, and ${liveFunding.length} live funding record${liveFunding.length === 1 ? '' : 's'} available to this briefing. These are workspace counts, not quality or eligibility judgments.`,
    weekly_focus: weeklyFocus,
    top_opportunities: topOpportunities,
    critical_risks: criticalRisks,
    paper_signals: livePapers.slice(0, 3).map((paper, index) => ({
      source_id: `P${index + 1}`,
      significance: 'Retrieved scholarly record available for review; verify the original source before relying on it.',
    })),
    funding_matches: liveFunding.slice(0, 3).map((opportunity, index) => ({
      source_id: `F${index + 1}`,
      action: 'Review eligibility and deadline on the official funding record.',
    })),
    project_health: liveProjects.slice(0, 10).map((project, index) => ({
      source_id: `J${index + 1}`,
      status: String(project.status || '').toLowerCase() === 'completed' ? 'green' : String(project.status || '').toLowerCase() === 'paused' ? 'yellow' : 'yellow',
      note: `Workspace status: ${text(project.status, 80) || 'not recorded'}. Review the next project milestone.`,
    })),
    priority_actions: priorityActions,
  }, { papers: livePapers, funding: liveFunding, projects: liveProjects, generatedAt, generationMode: 'records-only' });
}

/** Keep only bounded AI fields and exact IDs from the retrieved source lists. */
export function normalizeExecutiveBriefing(result, { papers = [], funding = [], projects = [], generatedAt = new Date().toISOString(), generationMode = 'ai' } = {}) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('The briefing provider returned an invalid result.');
  const livePapers = Array.isArray(papers) ? papers.slice(0, MAX_ITEMS) : [];
  const liveFunding = Array.isArray(funding) ? funding.slice(0, MAX_ITEMS) : [];
  const liveProjects = Array.isArray(projects) ? projects.slice(0, MAX_ITEMS) : [];
  const projectSignals = items(result.project_health).flatMap(signal => {
    const project = indexedSource(signal.source_id, 'J', liveProjects);
    const status = ['green', 'yellow', 'red'].includes(signal.status) ? signal.status : null;
    if (!project || !status) return [];
    return [{ project: text(project.title, 200), status, note: text(signal.note, 600) }];
  });
  const discoveries = items(result.paper_signals).flatMap(signal => {
    const paper = indexedSource(signal.source_id, 'P', livePapers);
    if (!paper) return [];
    return [{
      item: text(paper.title, 400),
      significance: text(signal.significance, 800),
      source_url: safeSourceUrl(paper.url),
      source: text(paper.source, 100),
    }];
  });
  const fundingAlerts = items(result.funding_matches).flatMap(match => {
    const opportunity = indexedSource(match.source_id, 'F', liveFunding);
    if (!opportunity) return [];
    return [{
      alert: text(opportunity.title, 400),
      action: text(match.action, 800),
      source_url: safeSourceUrl(opportunity.source_url),
      deadline: text(opportunity.deadline, 100),
    }];
  });
  const date = new Date(generatedAt);
  if (!Number.isFinite(date.getTime())) throw new Error('The briefing date is invalid.');

  return {
    generated_at: date.toISOString(),
    generation_mode: generationMode === 'records-only' ? 'records-only' : 'ai',
    strategic_summary: text(result.strategic_summary),
    weekly_focus: text(result.weekly_focus, 500),
    top_opportunities: items(result.top_opportunities).map(item => ({
      title: text(item.title, 240), reason: text(item.reason, 800), urgency: text(item.urgency, 100),
    })).filter(item => item.title && item.reason),
    critical_risks: items(result.critical_risks).map(item => ({
      risk: text(item.risk, 500), mitigation: text(item.mitigation, 800),
    })).filter(item => item.risk && item.mitigation),
    project_health: projectSignals,
    priority_actions: items(result.priority_actions).map(item => ({
      action: text(item.action, 500), deadline: text(item.deadline, 100), impact: text(item.impact, 300),
    })).filter(item => item.action),
    new_discoveries: discoveries.filter(item => item.item && item.source_url),
    funding_alerts: fundingAlerts.filter(item => item.alert && item.source_url),
    _source_counts: { papers: livePapers.length, funding: liveFunding.length },
  };
}

/** Revalidate a user-owned briefing snapshot before restoring it from Notes. */
export function normalizeStoredExecutiveBriefing(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The saved briefing is malformed.');
  const date = typeof value.generated_at === 'string' && value.generated_at.trim() ? new Date(value.generated_at) : new Date(NaN);
  if (!Number.isFinite(date.getTime())) throw new Error('The saved briefing date is invalid.');
  return {
    generated_at: date.toISOString(),
    generation_mode: value.generation_mode === 'records-only' ? 'records-only' : 'ai',
    strategic_summary: text(value.strategic_summary),
    weekly_focus: text(value.weekly_focus, 500),
    top_opportunities: items(value.top_opportunities).map(item => ({ title: text(item.title, 240), reason: text(item.reason, 800), urgency: text(item.urgency, 100) })).filter(item => item.title && item.reason),
    critical_risks: items(value.critical_risks).map(item => ({ risk: text(item.risk, 500), mitigation: text(item.mitigation, 800) })).filter(item => item.risk && item.mitigation),
    project_health: items(value.project_health).flatMap(item => ['green', 'yellow', 'red'].includes(item.status)
      ? [{ project: text(item.project, 200), status: item.status, note: text(item.note, 600) }].filter(entry => entry.project)
      : []),
    priority_actions: items(value.priority_actions).map(item => ({ action: text(item.action, 500), deadline: text(item.deadline, 100), impact: text(item.impact, 300) })).filter(item => item.action),
    new_discoveries: items(value.new_discoveries).map(item => ({
      item: text(item.item, 400), significance: text(item.significance, 800), source_url: safeSourceUrl(item.source_url), source: text(item.source, 100),
    })).filter(item => item.item && item.source_url),
    funding_alerts: items(value.funding_alerts).map(item => ({
      alert: text(item.alert, 400), action: text(item.action, 800), source_url: safeSourceUrl(item.source_url), deadline: text(item.deadline, 100),
    })).filter(item => item.alert && item.source_url),
    _source_counts: {
      papers: Number.isSafeInteger(value._source_counts?.papers) ? Math.max(0, Math.min(value._source_counts.papers, 10_000)) : 0,
      funding: Number.isSafeInteger(value._source_counts?.funding) ? Math.max(0, Math.min(value._source_counts.funding, 10_000)) : 0,
    },
  };
}

export function executiveBriefingNoteContent(briefing) {
  const snapshot = normalizeStoredExecutiveBriefing(briefing);
  const lines = [
    '# Weekly research briefing',
    `Generated: ${snapshot.generated_at}`,
    '',
    snapshot.generation_mode === 'records-only'
      ? 'This briefing is a records-only fallback. It contains no AI-generated conclusions.'
      : 'AI planning suggestions are conditional judgments, not verified outcomes.',
    '',
    '## Weekly focus',
    snapshot.weekly_focus || 'Not provided.',
    '',
    '## Strategic summary',
    snapshot.strategic_summary || 'Not provided.',
    '',
    '## Opportunities',
    ...(snapshot.top_opportunities || []).map(item => `- ${item.title}: ${item.reason}${item.urgency ? ` (${item.urgency})` : ''}`),
    ...(snapshot.top_opportunities?.length ? [] : ['No opportunities were returned.']),
    '',
    '## Critical risks',
    ...(snapshot.critical_risks || []).map(item => `- ${item.risk}: ${item.mitigation}`),
    ...(snapshot.critical_risks?.length ? [] : ['No critical risks were returned.']),
    '',
    '## Project health',
    ...(snapshot.project_health || []).map(item => `- ${item.project}: ${item.status} — ${item.note}`),
    ...(snapshot.project_health?.length ? [] : ['No verified project assessments were returned.']),
    '',
    '## Research signals',
    ...(snapshot.new_discoveries || []).map(item => `- ${item.item}: ${item.significance} ${item.source_url}`),
    ...(snapshot.new_discoveries?.length ? [] : ['No verified paper signals were selected.']),
    '',
    '## Funding alerts',
    ...(snapshot.funding_alerts || []).map(item => `- ${item.alert}${item.deadline ? ` — deadline ${item.deadline}` : ''}: ${item.action} ${item.source_url}`),
    ...(snapshot.funding_alerts?.length ? [] : ['No verified funding records were selected.']),
    '',
    '## Priority actions',
    ...(snapshot.priority_actions || []).map(item => `- ${item.action}${item.deadline ? ` — ${item.deadline}` : ''}`),
    ...(snapshot.priority_actions?.length ? [] : ['No priority actions were returned.']),
  ];
  return lines.join('\n').slice(0, 90_000);
}


export function executiveBriefingNotePayload(briefing) {
  const snapshot = normalizeStoredExecutiveBriefing(briefing);
  return { ...normalizeNote({ title: 'Executive Briefing — ' + snapshot.generated_at.slice(0, 10), content: executiveBriefingNoteContent(snapshot), tags: ['executive-briefing'], project_id: null }), kind: 'executive_briefing', briefing_payload: snapshot };
}
// JSONB may reorder object keys, but a receipt must preserve every value,
// array position and field, not just the normalized projection.
function exactSnapshot(actual, expected) {
  if (actual === expected) return true;
  if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object'
    || Array.isArray(actual) !== Array.isArray(expected)) return false;
  if (Array.isArray(expected) && actual.length !== expected.length) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length
    && keys.every(key => Object.hasOwn(actual, key) && exactSnapshot(actual[key], expected[key]));
}

export function verifyExecutiveBriefingNote(saved, payload, ownerId) {
  verifyNoteSaveReceipt(saved, payload, null, ownerId);
  if (!ownerId || saved.user_id !== ownerId || saved.kind !== 'executive_briefing' ||
      !exactSnapshot(saved.briefing_payload, payload.briefing_payload)) {
    throw new Error('Briefing note save could not be confirmed.');
  }
  return saved;
}
