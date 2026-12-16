// Operates only on the already owner-scoped graph, never grants access or fetches data.
const WORK = /^https:\/\/openalex\.org\/W\d+$/;
const TOPIC = /^https:\/\/openalex\.org\/T\d+$/;
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const rows = value => Array.isArray(value) ? value : [];
function paperReference(node) {
  return { id:node.id, label:node.label, sourceUrl:typeof node.openalex_id === 'string' && WORK.test(node.openalex_id) ? node.openalex_id : '' };
}

/** Suggest bounded cross-project connections from explicit saved paper links.
 * Shared indexed topics are possible connections, never citations or agreement.
 */
export function findCrossProjectLinks(graph, selectedProjectId) {
  const nodes = new Map(rows(graph?.nodes).map(node => [node.id,node]));
  if (nodes.get(selectedProjectId)?.type !== 'project') return [];
  const papersByProject = new Map();
  const topicsByPaper = new Map();
  for (const edge of rows(graph?.edges)) {
    if (edge.inferred !== false) continue;
    const from = nodes.get(edge.from), to = nodes.get(edge.to);
    if (edge.kind === 'project-paper' && from?.type === 'project' && to?.type === 'paper') {
      if (!papersByProject.has(from.id)) papersByProject.set(from.id,new Set());
      papersByProject.get(from.id).add(to.id);
    }
    if (edge.kind === 'indexed-topic' && from?.type === 'paper' && to?.type === 'topic'
      && typeof to.entity_id === 'string' && TOPIC.test(to.entity_id) && to.id === 'topic:'+to.entity_id) {
      if (!topicsByPaper.has(from.id)) topicsByPaper.set(from.id,new Set());
      topicsByPaper.get(from.id).add(to.id);
    }
  }
  function evidenceKeys(paperIds) {
    const result = new Map();
    for (const paperId of [...paperIds].sort(compare)) {
      const paper = nodes.get(paperId);
      if (typeof paper.openalex_id === 'string' && WORK.test(paper.openalex_id)) {
        if (!result.has(paper.openalex_id)) result.set(paper.openalex_id,{kind:'shared_work', label:'Same recorded OpenAlex work',paper});
      }
      for (const topicId of topicsByPaper.get(paperId) || []) {
        const topic = nodes.get(topicId);
        if (!result.has(topic.entity_id)) result.set(topic.entity_id,{kind:'shared_topic',label:topic.label,paper});
      }
    }
    return result;
  }
  const selected = evidenceKeys(papersByProject.get(selectedProjectId) || []);
  const matches = [];
  for (const [projectId,paperIds] of papersByProject) {
    if (projectId === selectedProjectId) continue;
    const evidence = [];
    for (const [sourceUrl,other] of evidenceKeys(paperIds)) {
      const first = selected.get(sourceUrl);
      if (!first) continue;
      evidence.push({kind:first.kind,label:first.label,sourceUrl,selectedPaper:paperReference(first.paper),relatedPaper:paperReference(other.paper),
        provenance:first.kind==='shared_work'?'Matching recorded OpenAlex work identifier in both projects; not independent replication.':'Shared recorded OpenAlex topic; possible connection only, not a citation or evidence of agreement.'});
    }
    if (!evidence.length) continue;
    evidence.sort((a,b)=>compare(a.kind==='shared_work'?'0':'1',b.kind==='shared_work'?'0':'1')||compare(a.sourceUrl,b.sourceUrl));
    matches.push({projectId,label:nodes.get(projectId).label,sharedWorks:evidence.filter(e=>e.kind==='shared_work').length,sharedTopics:evidence.filter(e=>e.kind==='shared_topic').length,evidence:evidence.slice(0,3)});
  }
  return matches.sort((a,b)=>b.sharedWorks-a.sharedWorks||b.sharedTopics-a.sharedTopics||compare(a.projectId,b.projectId)).slice(0,5);
}
