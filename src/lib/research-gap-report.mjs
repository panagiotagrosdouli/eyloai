import { checkReportCitationIds } from './eyra-citation-ids.mjs';
export const MAX_GAP_PAPERS = 20;
export function validateGapSourceSet(papers) {
  if (!Array.isArray(papers) || papers.length < 2 || papers.length > MAX_GAP_PAPERS || papers.some(p=>typeof p?.id!=='string'||!p.id) || new Set(papers.map(p=>p.id)).size!==papers.length) throw new Error('Choose 2 to 20 distinct saved publications.');
}
const fields={question:500,explanation:2000,counterevidence:2000,limitations:2000,uncertainty:2000,proposed_question:500,methodology:2000};
export function validateGapReport(report,papers) {
  validateGapSourceSet(papers);
  if (!report || !Array.isArray(report.gaps) || report.gaps.length>10) throw new Error('Invalid candidate gap report.');
  const sources=papers.map((_,i)=>({id:'P'+(i+1)}));
  const valid=new Set(sources.map(source=>source.id));
  return report.gaps.map(gap=>{
    if (!gap || typeof gap!=='object' || Array.isArray(gap)) throw new Error('Invalid gap candidate.');
    const result={};
    for (const [key,max] of Object.entries(fields)) {
      if(typeof gap[key]!=='string'||!gap[key].trim()||gap[key].length>max) throw new Error('Missing or oversized candidate '+key+'.');
      if (!checkReportCitationIds(gap[key],sources).valid) throw new Error('Invalid candidate '+key+' source reference.');
      result[key]=gap[key].trim();
    }
    for (const key of ['supporting_papers','counterevidence_papers']) {
      const ids=gap[key];
      if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!valid.has(id))||(key==='supporting_papers'&&!ids.length)) throw new Error('Invalid '+key+' source references.');
      result[key]=[...ids];
    }
    return result;
  });
}
export function validatePaperComparison(report,papers) {
  validateGapSourceSet(papers);
  const fields=['research_objectives','methods_and_samples','findings','disagreements','limitations','synthesis'];
  if(!report||typeof report!=='object'||Array.isArray(report)||Object.keys(report).length!==fields.length) throw new Error('Invalid comparison report.');
  const sources=papers.map((_,i)=>({id:'P'+(i+1)}));
  for (const field of fields) if(typeof report[field]!=='string'||!report[field].trim()||report[field].length>4000||!checkReportCitationIds(report[field],sources).valid) throw new Error('Invalid comparison section or source reference.');
  if(!checkReportCitationIds(fields.map(field=>report[field]).join('\n'),sources).citedIds.length) throw new Error('Comparison omitted source identifiers.');
  return Object.fromEntries(fields.map(field=>[field,report[field]]));
}
