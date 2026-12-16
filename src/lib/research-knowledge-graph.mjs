function canonicalOpenAlexEntity(value, kind) {
  if (typeof value !== 'string') return '';
  const match = /^https:\/\/openalex\.org\/([AIT]\d+)$/i.exec(value.trim());
  return match && match[1][0].toUpperCase() === kind ? 'https://openalex.org/' + match[1].toUpperCase() : '';
}
const MAX_SAVED_RECORDS = 250;

function safeExternalUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

/** Accept exact OpenAlex work IDs, never a DOI or an inferred title match. */
export function canonicalOpenAlexWorkId(value) {
  if (typeof value !== 'string') return '';
  const match = /^(?:https:\/\/openalex\.org\/)?(W\d+)$/i.exec(value.trim());
  return match ? 'https://openalex.org/' + match[1].toUpperCase() : '';
}

export function recordedOpenAlexWorkId(paper) {
  if (!paper || paper.metadata_conflict) return '';
  const candidates = new Set([paper.id, paper.source_id, paper.openalex_id, paper.url]
    .map(canonicalOpenAlexWorkId).filter(Boolean));
  return candidates.size === 1 ? [...candidates][0] : '';
}

function stableRecordId(value) {
  if (typeof value !== 'string') return '';
  return value && value === value.trim() && value.length <= 240 ? value : '';
}

// Discard all conflicting copies before applying the graph's display limit.
// In particular, a hidden duplicate must not supply an edge for a visible node.
function uniqueSavedRows(value, idFor = row => stableRecordId(row?.id)) {
  const rows = listOf(value);
  const counts = new Map();
  for (const row of rows) {
    const id = idFor(row);
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return {
    rows: rows.filter(row => counts.get(idFor(row)) === 1).slice(0, MAX_SAVED_RECORDS),
    ambiguous: [...counts.values()].filter(count => count > 1).length,
  };
}

function addNode(nodes, node) {
  if (!node.id || nodes.has(node.id)) return;
  nodes.set(node.id, { ...node, source_url: safeExternalUrl(node.source_url) });
}

function addEdge(edges, edge) {
  if (!edge.from || !edge.to || edge.from === edge.to) return;
  // Evidence-specific edges preserve separate source works for affiliations.
  const id = JSON.stringify([edge.kind, edge.from, edge.to, edge.evidence_work || '']);
  if (!edges.has(id)) edges.set(id, { ...edge, id, source_url: safeExternalUrl(edge.source_url) });
}

function topicKey(topic) {
  const id = canonicalOpenAlexEntity(topic?.id, 'T');
  return id ? `topic:${id}` : '';
}

function listOf(value) {
  return Array.isArray(value) ? value : [];
}

export function buildResearchKnowledgeGraph({ papers = [], researchers = [], projects = [], notes = [], tasks = [], files = [], opportunities = [] } = {}) {
  const nodes = new Map();
  const edges = new Map();
  const paperNodes = new Map();
  const projectIds = new Set();
  const collections = [
    uniqueSavedRows(projects),
    uniqueSavedRows(papers, row => stableRecordId(row?.id) || stableRecordId(row?.source_id)),
    uniqueSavedRows(researchers),
    uniqueSavedRows(notes),
    uniqueSavedRows(tasks),
    uniqueSavedRows(files),
    uniqueSavedRows(opportunities),
  ];
  const [projectRows, paperRows, researcherRows, allNotes, taskRows, fileRows, opportunityRows] = collections.map(result => result.rows);
  const noteRows = allNotes.filter(row => !row.archived_at && !row.archived);
  const ambiguousSavedIdentities = collections.reduce((sum, result) => sum + result.ambiguous, 0);

  for (const project of projectRows) {
    const id = stableRecordId(project?.id);
    if (!id) continue;
    const nodeId = `project:${id}`;
    projectIds.add(id);
    addNode(nodes, {
      id: nodeId,
      entity_id: id,
      type: 'project',
      label: String(project.title || 'Untitled project').slice(0, 180),
      details: String(project.goal || project.description || '').slice(0, 500),
      source_url: '',
      provenance: 'Saved project record',
    });
  }

  for (const [type, rows] of [['note', noteRows], ['task', taskRows]]) {
    for (const record of rows) {
      const id = stableRecordId(record?.id);
      if (!id) continue;
      const nodeId = `${type}:${id}`;
      addNode(nodes, {
        id: nodeId, entity_id: id, type,
        label: String(record.title || (type === 'note' ? 'Untitled note' : 'Untitled task')).slice(0, 180),
        details: type === 'note' ? listOf(record.tags).map(String).join(' · ').slice(0, 500) : String(record.status || 'Recorded task').slice(0, 120),
        source_url: '',
        href: `${type === 'note' ? '/notes' : '/life'}?focus=${encodeURIComponent(id)}`,
        provenance: type === 'note' ? 'Your saved note; not an independently verified publication' : 'Your saved task; status is recorded by you',
      });
      const projectId = stableRecordId(record.project_id);
      if (projectIds.has(projectId)) addEdge(edges, {
        from: `project:${projectId}`, to: nodeId, kind: `project-${type}`,
        label: type === 'note' ? 'Note linked to project' : 'Task linked to project',
        source_url: '', provenance: 'Explicit project_id on the saved EYLO record; not a citation', inferred: false,
      });
    }
  }

  for (const file of fileRows) {
    const id = stableRecordId(file?.id);
    if (!id) continue;
    const nodeId = `document:${id}`;
    addNode(nodes, {
      id: nodeId, entity_id: id, type: 'document',
      label: String(file.name || 'Private document').slice(0, 180),
      details: [file.mime_type, file.size_bytes ? `${file.size_bytes} bytes` : ''].filter(Boolean).join(' · ').slice(0, 300),
      source_url: '', href: `/files?focus=${encodeURIComponent(id)}`,
      provenance: 'Private file metadata only; contents were not extracted or indexed',
    });
    const projectId = stableRecordId(file.project_id);
    if (projectIds.has(projectId)) addEdge(edges, {
      from: `project:${projectId}`, to: nodeId, kind: 'project-document',
      label: 'File linked to project', source_url: '',
      provenance: 'Explicit project_id on the owner-scoped file record', inferred: false,
    });
  }

  for (const opportunity of opportunityRows) {
    const id = stableRecordId(opportunity?.id);
    if (!id) continue;
    const nodeId = `opportunity:${id}`;
    const projectId = stableRecordId(opportunity.project_id);
    const title = String(opportunity.title || 'Saved opportunity').slice(0, 180);
    const linked = projectIds.has(projectId);
    addNode(nodes, {
      id: nodeId, entity_id: id, type: 'opportunity',
      label: title,
      details: [opportunity.source, opportunity.agency, opportunity.deadline ? `Recorded deadline: ${opportunity.deadline}` : ''].filter(value => typeof value === 'string' && value).join(' · ').slice(0, 500),
      source_url: safeExternalUrl(opportunity.url) || safeExternalUrl(opportunity.source_url),
      href: `/library?tab=opportunities${linked ? '&project_id=' + encodeURIComponent(projectId) : ''}`,
      provenance: 'Saved funding opportunity metadata; current deadline and eligibility are not verified here',
    });
    if (linked) addEdge(edges, {
      from: `project:${projectId}`, to: nodeId, kind: 'project-opportunity',
      label: 'Opportunity saved to project', source_url: '',
      provenance: 'Explicit project_id on the saved EYLO opportunity; not an eligibility or award decision',
      inferred: false,
    });
  }

  for (const paper of paperRows) {
    const recordId = stableRecordId(paper?.id) || stableRecordId(paper?.source_id);
    if (!recordId) continue;
    const nodeId = `paper:${recordId}`;
    const openalexId = recordedOpenAlexWorkId(paper);
    const sourceUrl = safeExternalUrl(paper.url) || openalexId;
    addNode(nodes, {
      id: nodeId,
      entity_id: recordId,
      type: 'paper',
      label: String(paper.title || 'Untitled publication').slice(0, 220),
      details: [paper.year, paper.source || 'Saved paper', paper.doi ? `DOI ${paper.doi}` : ''].filter(Boolean).join(' · '),
      source_url: sourceUrl,
      provenance: sourceUrl ? 'Saved publication metadata; open the source record' : 'Saved publication metadata; source URL not recorded',
      openalex_id: openalexId,
    });
    paperNodes.set(nodeId, { paper, openalexId });

    const projectId = stableRecordId(paper.project_id);
    if (projectIds.has(projectId)) {
      addEdge(edges, {
        from: `project:${projectId}`,
        to: nodeId,
        kind: 'project-paper',
        label: 'Saved to project',
        source_url: '',
        provenance: 'EYLO project/library record',
        inferred: false,
      });
    }

    for (const authorship of listOf(paper.authorships).slice(0, 100)) {
      const authorId = canonicalOpenAlexEntity(authorship?.author_id, 'A');
      if (!authorId) continue;
      const authorNodeId = `author:${authorId}`;
      addNode(nodes, {
        id: authorNodeId,
        entity_id: authorId,
        type: 'author',
        label: String(authorship.author_name || 'Named author').slice(0, 180),
        details: 'OpenAlex author identifier',
        source_url: authorId,
        provenance: 'Authorship recorded by OpenAlex for this publication',
      });
      addEdge(edges, {
        from: authorNodeId,
        to: nodeId,
        kind: 'authorship',
        label: 'Authored',
        source_url: sourceUrl,
        provenance: 'OpenAlex publication authorship',
        inferred: false,
      });

      for (const institution of listOf(authorship.institutions).slice(0, 5)) {
        const institutionId = canonicalOpenAlexEntity(institution?.id, 'I');
        if (!institutionId) continue;
        const institutionNodeId = `institution:${institutionId}`;
        addNode(nodes, {
          id: institutionNodeId,
          entity_id: institutionId,
          type: 'institution',
          label: String(institution.name || 'Institution').slice(0, 180),
          details: 'Affiliation recorded on this publication',
          source_url: institutionId,
          provenance: 'OpenAlex publication affiliation',
        });
        addEdge(edges, {
          from: authorNodeId,
          to: institutionNodeId,
          kind: 'publication-affiliation',
          evidence_work: nodeId,
          label: 'Affiliated on this work',
          source_url: sourceUrl,
          provenance: 'OpenAlex authorship affiliation; not necessarily current',
          inferred: false,
        });
      }
    }

    for (const topic of listOf(paper.openalex_topics).slice(0, 10)) {
      const nodeIdForTopic = topicKey(topic);
      if (!nodeIdForTopic) continue;
      addNode(nodes, {
        id: nodeIdForTopic,
        entity_id: canonicalOpenAlexEntity(topic.id, 'T'),
        type: 'topic',
        label: String(topic.name || 'Indexed topic').slice(0, 180),
        details: 'OpenAlex topic classification',
        source_url: canonicalOpenAlexEntity(topic.id, 'T'),
        provenance: 'OpenAlex indexed topic for this publication',
      });
      addEdge(edges, {
        from: nodeId,
        to: nodeIdForTopic,
        kind: 'indexed-topic',
        label: 'Indexed under',
        source_url: sourceUrl,
        provenance: 'OpenAlex topic classification',
        inferred: false,
      });
    }

    const savedPaperId = stableRecordId(paper.id);
    const annotations = projectIds.has(projectId) && savedPaperId
      ? projectRows.find(row => row.id === projectId)?.evidence_matrix?.annotations : null;
    const note = annotations && typeof annotations === 'object' && !Array.isArray(annotations) && Object.hasOwn(annotations, savedPaperId)
      ? annotations[savedPaperId] : null;
    const studyDesign = note && typeof note === 'object' && !Array.isArray(note)
      && Object.hasOwn(note, 'study_design') && typeof note.study_design === 'string'
      ? note.study_design.trim().slice(0, 300) : '';
    if (studyDesign) {
      const methodNodeId = `method-note:${JSON.stringify([projectId, savedPaperId])}`;
      addNode(nodes, {
        id: methodNodeId,
        entity_id: `${paper.project_id}:${paper.id}`,
        type: 'methodology',
        label: studyDesign,
        details: 'Researcher-authored evidence matrix note',
        source_url: '',
        provenance: 'Researcher note in a linked EYLO project; not independently verified',
      });
      addEdge(edges, {
        from: nodeId,
        to: methodNodeId,
        kind: 'method-note',
        label: 'Method note',
        source_url: sourceUrl,
        provenance: 'Researcher-authored project note',
        inferred: false,
      });
    }
  }

  for (const researcher of researcherRows) {
    const openalexId = canonicalOpenAlexEntity(researcher?.openalex_id, 'A');
    if (!openalexId) continue;
    const nodeId = `author:${openalexId}`;
    addNode(nodes, {
      id: nodeId,
      entity_id: openalexId,
      type: 'researcher',
      label: String(researcher.name || 'Saved researcher').slice(0, 180),
      details: [researcher.institution, researcher.orcid ? `ORCID ${researcher.orcid}` : ''].filter(Boolean).join(' · '),
      source_url: safeExternalUrl(researcher.profile_url) || openalexId,
      provenance: 'Saved researcher record; source profile link available',
    });
    const savedResearcherNode = nodes.get(nodeId);
    if (savedResearcherNode) {
      nodes.set(nodeId, {
        ...savedResearcherNode,
        type: 'researcher',
        label: String(researcher.name || savedResearcherNode.label).slice(0, 180),
        details: [researcher.institution, researcher.orcid ? `ORCID ${researcher.orcid}` : ''].filter(Boolean).join(' · '),
        provenance: 'Saved researcher record; source profile link available',
      });
    }
    const projectId = stableRecordId(researcher.project_id);
    if (projectIds.has(projectId)) {
      addEdge(edges, {
        from: `project:${projectId}`,
        to: nodeId,
        kind: 'project-researcher',
        label: 'Saved to project',
        source_url: safeExternalUrl(researcher.profile_url) || openalexId,
        provenance: 'EYLO project/library record',
        inferred: false,
      });
    }
    for (const topic of listOf(researcher.openalex_topics).slice(0, 10)) {
      const topicNodeId = topicKey(topic);
      if (!topicNodeId) continue;
      addNode(nodes, {
        id: topicNodeId,
        entity_id: canonicalOpenAlexEntity(topic.id, 'T'),
        type: 'topic',
        label: String(topic.name || 'Indexed topic').slice(0, 180),
        details: 'OpenAlex topic classification',
        source_url: canonicalOpenAlexEntity(topic.id, 'T'),
        provenance: 'OpenAlex indexed topic for this researcher record',
      });
      addEdge(edges, {
        from: nodeId,
        to: topicNodeId,
        kind: 'researcher-topic',
        label: 'Research record topic',
        source_url: safeExternalUrl(researcher.profile_url) || openalexId,
        provenance: researcher.research_topics_source || 'OpenAlex researcher metadata',
        inferred: false,
      });
    }
  }

  const openAlexPapers = new Map();
  const ambiguousWorkIds = new Set();
  for (const [nodeId, row] of paperNodes) {
    if (!row.openalexId) continue;
    if (openAlexPapers.has(row.openalexId)) ambiguousWorkIds.add(row.openalexId);
    else openAlexPapers.set(row.openalexId, { nodeId, paper: row.paper });
  }

  for (const [nodeId, { paper, openalexId }] of paperNodes) {
    if (openalexId && !ambiguousWorkIds.has(openalexId)) {
      for (const referencedWorkId of listOf(paper.referenced_work_ids).slice(0, 100)) {
        const canonical = canonicalOpenAlexWorkId(referencedWorkId);
        if (!canonical || canonical === openalexId || ambiguousWorkIds.has(canonical)) continue;
        const cited = openAlexPapers.get(canonical);
        if (!cited) continue;
        addEdge(edges, {
          from: nodeId,
          to: cited.nodeId,
          kind: 'citation',
          label: 'Cites',
          source_url: safeExternalUrl(paper.url) || openalexId,
          provenance: 'OpenAlex referenced-work identifier; both papers are in this library',
          inferred: false,
        });
      }
    }
  }

  const paperTopics = new Map();
  for (const edge of edges.values()) {
    if (edge.kind !== 'indexed-topic') continue;
    const topicId = edge.to;
    const topic = nodes.get(topicId);
    if (!paperTopics.has(topicId)) paperTopics.set(topicId, []);
    paperTopics.get(topicId).push({ paperId: edge.from, topicName: topic?.label || 'shared topic' });
  }
  for (const rows of paperTopics.values()) {
    const linkedPairs = new Set();
    const maxRelatedPerPaper = Math.min(3, rows.length - 1);
    for (let left = 0; left < rows.length; left += 1) {
      for (let offset = 1; offset <= maxRelatedPerPaper; offset += 1) {
        const right = (left + offset) % rows.length;
        const pair = [rows[left].paperId, rows[right].paperId].sort().join('|');
        if (linkedPairs.has(pair)) continue;
        linkedPairs.add(pair);
        addEdge(edges, {
          from: rows[left].paperId,
          to: rows[right].paperId,
          kind: 'topic-similarity',
          label: `Shared indexed topic: ${rows[left].topicName}`,
          source_url: '',
          provenance: 'Inferred similarity from one shared OpenAlex topic; this is not a citation or proof of scientific agreement',
          inferred: true,
        });
      }
    }
  }

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    coverage: {
      papers: paperRows.length,
      researchers: researcherRows.length,
      projects: projectRows.length,
      notes: [...nodes.values()].filter(node => node.type === 'note').length,
      tasks: [...nodes.values()].filter(node => node.type === 'task').length,
      files: [...nodes.values()].filter(node => node.type === 'document').length,
      opportunities: [...nodes.values()].filter(node => node.type === 'opportunity').length,
      authorshipRecords: [...edges.values()].filter(edge => edge.kind === 'authorship').length,
      citationLinks: [...edges.values()].filter(edge => edge.kind === 'citation').length,
      ambiguousCitationIdentities: ambiguousWorkIds.size,
      ambiguousSavedIdentities,
      inferredTopicLinks: [...edges.values()].filter(edge => edge.inferred).length,
    },
  };
}

export function filterResearchKnowledgeGraph(graph, { query = '', types = null } = {}) {
  const normalizedQuery = String(query || '').trim().toLowerCase();
  const allowedTypes = Array.isArray(types) ? new Set(types) : null;
  const nodes = listOf(graph?.nodes).filter(node => {
    if (allowedTypes && !allowedTypes.has(node.type)) return false;
    if (!normalizedQuery) return true;
    return `${node.label} ${node.details || ''} ${node.provenance || ''}`.toLowerCase().includes(normalizedQuery);
  });
  const visibleIds = new Set(nodes.map(node => node.id));
  const edges = listOf(graph?.edges).filter(edge => visibleIds.has(edge.from) && visibleIds.has(edge.to));
  return { nodes, edges };
}

/** Keep small record types visible when another collection fills the canvas. */
export function selectResearchGraphNodes(nodes, limit = 120) {
  const groups = new Map();
  for (const node of listOf(nodes)) {
    if (!groups.has(node.type)) groups.set(node.type, []);
    groups.get(node.type).push(node);
  }
  const selected = [];
  const maximum = Math.max(0, Math.min(120, Math.floor(Number(limit) || 0)));
  const queues = [...groups.values()];
  for (let index = 0; selected.length < maximum; index += 1) {
    let added = false;
    for (const queue of queues) {
      if (queue[index] && selected.length < maximum) { selected.push(queue[index]); added = true; }
    }
    if (!added) break;
  }
  return selected;
}

export function getRelatedKnowledgeNodes(graph, nodeId) {
  const nodes = new Map(listOf(graph?.nodes).map(node => [node.id, node]));
  return listOf(graph?.edges).flatMap(edge => {
    if (edge.from !== nodeId && edge.to !== nodeId) return [];
    const relatedId = edge.from === nodeId ? edge.to : edge.from;
    const node = nodes.get(relatedId);
    return node ? [{ node, edge }] : [];
  });
}

/** The selected node's relationship to the other record, not a reversed citation. */
export function describeRelatedKnowledgeEdge(edge, selectedId) {
  if (edge?.kind === 'citation') return edge.from === selectedId ? 'Cites' : 'Cited by';
  return edge?.label || '';
}

/**
 * Project view over the already owner-scoped graph, not an authorization grant.
 * Include explicitly linked workspace records and their recorded source context.
 * Never traverse shared authors/topics into another project's papers or use an
 * affiliation evidenced by a work outside this project's saved papers.
 */
export function scopeResearchKnowledgeGraph(graph, projectNodeId = '') {
  const nodes = listOf(graph?.nodes);
  const edges = listOf(graph?.edges);
  if (!projectNodeId) return { nodes, edges };
  const byId = new Map(nodes.map(node => [node.id, node]));
  if (byId.get(projectNodeId)?.type !== 'project') return { nodes: [], edges: [] };
  const visible = new Set([projectNodeId]);
  const retained = new Set();
  const linkedPapers = new Set();
  const linkedResearchers = new Set();
  const directTypes = new Map([
    ['project-paper', ['paper']], ['project-note', ['note']],
    ['project-task', ['task']], ['project-document', ['document']],
    ['project-opportunity', ['opportunity']],
    ['project-researcher', ['researcher', 'author']],
  ]);
  const keep = edge => {
    if (!byId.has(edge.from) || !byId.has(edge.to)) return;
    retained.add(edge);
    visible.add(edge.from);
    visible.add(edge.to);
  };
  for (const edge of edges) {
    if (edge.from !== projectNodeId || !directTypes.get(edge.kind)?.includes(byId.get(edge.to)?.type)) continue;
    keep(edge);
    if (edge.kind === 'project-paper') linkedPapers.add(edge.to);
    if (edge.kind === 'project-researcher') linkedResearchers.add(edge.to);
  }
  for (const edge of edges) {
    if (edge.kind === 'authorship' && linkedPapers.has(edge.to)) keep(edge);
    if (['indexed-topic', 'method-note'].includes(edge.kind) && linkedPapers.has(edge.from)) keep(edge);
    if (edge.kind === 'researcher-topic' && linkedResearchers.has(edge.from)) keep(edge);
    if (['citation', 'topic-similarity'].includes(edge.kind) && linkedPapers.has(edge.from) && linkedPapers.has(edge.to)) keep(edge);
  }
  for (const edge of edges) {
    if (edge.kind === 'publication-affiliation' && linkedPapers.has(edge.evidence_work) && visible.has(edge.from)) keep(edge);
  }
  return { nodes: nodes.filter(node => visible.has(node.id)), edges: edges.filter(edge => retained.has(edge)) };
}
