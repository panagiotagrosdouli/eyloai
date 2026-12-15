const nodeTypes=new Set(['project','note','task','document','opportunity','paper','researcher','author','institution','topic','methodology']);
const edgeKinds=new Set(['project-note','project-task','project-document','project-opportunity','project-paper','project-researcher','authorship','publication-affiliation','indexed-topic','method-note','researcher-topic','citation','topic-similarity']);

/** Export only the explicitly supplied displayed graph, with ephemeral IDs and no labels, URLs or content. */
export function buildResearchGraphTopology(nodes,edges){
  if(!Array.isArray(nodes)||!Array.isArray(edges)||nodes.length>120||edges.length>30000)throw new Error('Unsupported displayed graph size.');
  const ids=new Map();
  const safeNodes=nodes.map((node,index)=>{
    if(typeof node?.id!=='string'||!node.id||ids.has(node.id)||!nodeTypes.has(node.type))throw new Error('Invalid or ambiguous node.');
    const id='n'+(index+1);ids.set(node.id,id);
    return {id,type:node.type};
  });
  const seen=new Set();
  const safeEdges=edges.map(edge=>{
    if(typeof edge?.id!=='string'||!edge.id||seen.has(edge.id)||!ids.has(edge.from)||!ids.has(edge.to)||edge.from===edge.to||!edgeKinds.has(edge.kind)||typeof edge.inferred!=='boolean')throw new Error('Invalid displayed edge.');
    if(edge.inferred!==(edge.kind==='topic-similarity'))throw new Error('Inconsistent inferred edge classification.');
    seen.add(edge.id);
    return {from:ids.get(edge.from),to:ids.get(edge.to),kind:edge.kind,inferred:edge.inferred};
  });
  return {format:'eylo-graph-topology-v1',scope:'Displayed graph only; filters and canvas limits apply',labelsIncluded:false,originalIdsIncluded:false,anonymityGuaranteed:false,nodes:safeNodes,edges:safeEdges,limitation:'Topology may itself reveal sensitive relationships. Inferred topic similarity is not citation or scientific agreement; recorded links are not independently verified.'};
}
