import { normalizeNote } from './notes-domain.mjs';
import { validateEyraAgentAnswer } from './eyra-agent-evidence.mjs';
import { buildResearchReport } from './research-report-export.mjs';

export function buildAgentNote({kind, query, answer, sources, notice = ''}) {
  if (!['research','funding','collaboration','grant','startup'].includes(kind)) throw new Error('Unknown specialist agent.');
  if (typeof query !== 'string' || !query.trim() || query.length > 500) throw new Error('Invalid original question.');
  const checked = validateEyraAgentAnswer(answer, kind, {records:sources});
  const report = JSON.parse(buildResearchReport({tool:'eyra-agent-'+kind,query,analysis:{markdown:checked.answer},sources,caveat:notice}));
  const manifest = report.sources.map(s => '['+s.reference+'] '+s.title+' — '+s.publisher+' — '+(s.url || 'No safe URL')).join('\n');
  return normalizeNote({title:('EYRA '+kind+': '+query).slice(0,200),tags:['eyra','agent-report',kind],content:['AI-generated draft; source IDs checked, scientific claims not independently verified.', 'Original question: '+query, notice, checked.answer, 'Retrieved source metadata:', manifest || 'No retrieved records; planning only.'].filter(Boolean).join('\n\n')});
}
