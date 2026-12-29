import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectResearchInventory, buildResearchJourney, researchJourneyLinks, researchJourneyNextAction, researchJourneyEyraHref, researchJourneyPaperHref } from '../src/lib/research-journey.mjs';

const project = { id: 'p one/unsafe?', title: 'Coastal methods', goal: 'Review coastal evidence' };
const read = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');

test('research journey never equates saved fields with scientific verification', () => {
  const stages = buildResearchJourney(project, { linkedPapers: 4, papersLoaded: true });
  assert.deepEqual(stages.map(stage => stage.id), ['question', 'sources', 'gaps', 'protocol', 'writing']);
  assert.equal(stages[1].statusText, '4 linked papers');
  assert.equal(stages[2].status, 'review');
  assert.match(stages[2].caveat, /never proof/);
  assert.match(stages[3].caveat, /not methodological quality/);
  assert.match(stages[4].caveat, /not checked for citations/);
});

test('unknown and failed evidence reads cannot look like an empty project', () => {
  const unknown = buildResearchJourney(project, { linkedPapers: 0, papersLoaded: false });
  assert.equal(unknown[1].status, 'unknown');
  assert.match(unknown[1].statusText, /unavailable/);
  assert.equal(buildResearchJourney(project, { linkedPapers: -2, papersLoaded: true })[1].status, 'unknown');
  const empty = buildResearchJourney(project, { linkedPapers: 0, papersLoaded: true });
  assert.equal(empty[1].status, 'next');
  assert.equal(empty[1].statusText, '0 linked papers');
});

test('protocol and thesis progress describe actual recorded fields only', () => {
  const ready = buildResearchJourney({ ...project,
    review_protocol: {
      question: 'RQ', search_databases: 'Crossref', search_strings: 'A AND B',
      inclusion_criteria: 'Peer reviewed', exclusion_criteria: 'Non-study',
    },
    thesis_outline: { chapters: [{ id: 'c1' }, { id: 'c2' }] },
  }, { linkedPapers: 1, papersLoaded: true });
  assert.equal(ready[3].statusText, '5 of 5 key method fields recorded');
  assert.equal(ready[4].statusText, '2 outlined chapters');
  assert.match(ready[3].caveat, /PRISMA/);
  assert.equal(buildResearchJourney({ ...project, review_protocol: { question: 'RQ' } })[3].statusText, '1 of 5 key method fields recorded');
});

test('all project deep links encode identifiers rather than allowing route traversal', () => {
  const links = researchJourneyLinks(project.id);
  for (const key of ['project', 'gaps', 'review', 'thesis', 'library']) {
    assert.ok(links[key].includes(encodeURIComponent(project.id)), key);
    assert.ok(!links[key].includes('/unsafe?'), key);
  }
  assert.equal(buildResearchJourney(null).length, 0);
  assert.equal(links.gaps.split('?')[0], '/research-gaps');
  assert.equal(new URL(links.library, 'https://example.org').searchParams.get('project_id'), project.id);
});

test('research journey is protected and discoverable across existing workflows', () => {
  const app = read('App.jsx');
  const home = read('components/dashboard/EyraHome.jsx');
  const tools = read('lib/product-directory.mjs');
  const projectPage = read('pages/ProjectDetail.jsx');
  const gaps = read('pages/ResearchGaps.jsx');
  assert.ok(app.includes('path="/research-journey" element={<ResearchJourney />}'));
  assert.ok(tools.includes("href: '/research-journey'"));
  assert.ok(tools.includes("href: '/research-journey'"));
  assert.ok(projectPage.includes("'/research-journey?project_id='"));
  assert.ok(gaps.includes("base44.entities.SavedPaper.filterPage({ project_id: requestedProjectId }"));
  assert.ok(gaps.includes("base44.entities.SavedPaper.listPage('-created_date', RESEARCH_GAP_PAPER_PAGE_SIZE, 0, ownerId)"));
  assert.ok(gaps.includes('base44.entities.Project.listPage'));
  assert.ok(gaps.includes('Load older saved papers'));
  assert.ok(gaps.includes('<ResearchGapsWorkspace key={JSON.stringify([user.id, routeParams.get(\'project_id\') || \'\'])} ownerId={user.id} />'));
  assert.ok(gaps.includes('Project.get(requestedProjectId, ownerId)'));
});

test('research journey handles read errors without inventing results or mutating projects', () => {
  const page = read('pages/ResearchJourney.jsx');
  assert.ok(page.includes('base44.entities.Project.get(selectedId, ownerId)'));
  assert.ok(page.includes("base44.entities.SavedPaper.filter({ project_id: chosen.id }, '-created_date', 100, ownerId)"));
  assert.ok(page.includes('Project papers could not be loaded'));
  assert.ok(page.includes('No conclusion about evidence availability'));
  assert.ok(page.includes('role="alert"'));
  assert.ok(page.includes('researchJourneyEyraHref(project?.id)'));
  assert.ok(page.includes('Ask EYRA about this project'));
  assert.ok(!page.includes('eylo:open-eyra'));
  assert.ok(!page.includes('SavedPaper.create('));
  assert.ok(!page.includes('Project.update('));
});

test('linked project sources are displayed only with safe original links and provenance caveats', () => {
  const page = read('pages/ResearchJourney.jsx');
  assert.ok(page.includes('isSafeLiteratureSourceUrl(paper.url)'));
  assert.ok(page.includes('rel="noopener noreferrer"'));
  assert.ok(page.includes('Saved metadata from this project, not independently verified source quality'));
  assert.ok(page.includes('Source link unavailable'));
  assert.ok(page.includes('papers.slice(0, 4)'));
});

test('bounded scholarly reads never advertise an exhaustive paper count', () => {
  const capped = buildResearchJourney(project, { linkedPapers: 100, papersLoaded: true, paperLimit: 100 });
  assert.equal(capped[1].statusText, 'At least 100 recently linked papers (limited view)');
  const uncapped = buildResearchJourney(project, { linkedPapers: 99, papersLoaded: true, paperLimit: 100 });
  assert.equal(uncapped[1].statusText, '99 linked papers');
  assert.equal(buildResearchJourney(project, { linkedPapers: 100, papersLoaded: false })[1].status, 'unknown');
});

test('the next step never treats failed source reads as zero records', () => {
  const unknown = buildResearchJourney(project, { papersLoaded: false });
  assert.equal(researchJourneyNextAction(unknown).label, 'Verify your evidence coverage');
  assert.equal(researchJourneyNextAction(unknown).href, null);
  const noGoal = buildResearchJourney({ ...project, goal: '' }, { linkedPapers: 0, papersLoaded: true });
  assert.equal(researchJourneyNextAction(noGoal).label, 'Define your research goal');
  const none = buildResearchJourney(project, { linkedPapers: 0, papersLoaded: true });
  assert.equal(researchJourneyNextAction(none).label, 'Find and assess publications');
});

test('the next step reflects recorded method and author-controlled writing', () => {
  const missingProtocol = buildResearchJourney(project, { linkedPapers: 2, papersLoaded: true });
  assert.equal(researchJourneyNextAction(missingProtocol).label, 'Record a reproducible review method');
  const documented = { ...project, review_protocol: {
    question: 'RQ', search_databases: 'Crossref', search_strings: 'search',
    inclusion_criteria: 'criterion', exclusion_criteria: 'criterion',
  } };
  const outline = buildResearchJourney(documented, { linkedPapers: 2, papersLoaded: true });
  assert.equal(researchJourneyNextAction(outline).label, 'Outline your thesis');
  const withChapters = buildResearchJourney({ ...documented, thesis_outline: { chapters: [{ id: '1' }] } }, { linkedPapers: 2, papersLoaded: true });
  assert.equal(researchJourneyNextAction(withChapters).label, 'Review your scientific evidence');
  assert.match(researchJourneyNextAction(withChapters).description, /do not certify completion/);
  assert.equal(researchJourneyNextAction([]), null);
});

test('optional project records isolate malformed data from other counts and report documented evidence only', () => {
  const project = { id: 'p1', research_journal: [null], experiment_records: null,
    reproducibility_review: { version: 1, manuscript_reference: 'Protocol A',
      entries: { analysis: { status: 'documented', evidence: 'Appendix A' } } } };
  const cards = projectResearchInventory(project);
  assert.match(cards[0].summary, /unavailable/);
  assert.match(cards[1].summary, /unavailable/);
  assert.equal(cards[2].summary, '0 saved records');
  assert.equal(cards[3].summary, '1 of 8 items documented');
  assert.equal(cards[3].href, '/projects/p1?tab=reproducibility');
  assert.match(projectResearchInventory({ id: 'p1', reproducibility_review: {} })[3].summary, /unavailable/);
  assert.deepEqual(projectResearchInventory({ id: '../p1' }), []);
});


test('project EYRA handoff uses only canonical context identifiers', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  assert.equal(researchJourneyEyraHref(id), '/projects/' + id + '?eyra=open');
  for (const invalid of [null, {}, '../project', 'p1', [id], '10000000-0000-0000-0000-000000000001']) assert.equal(researchJourneyEyraHref(invalid), null);
  const layout = read('components/layout/AppLayout.jsx');
  assert.ok(layout.includes("get('eyra') !== 'open'"));
  assert.ok(layout.includes("kind: 'project', id: projectRoute[1]"));
});

test('project reading handoff preserves exact paper and project without accepting unrelated records', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const paper = { id: '20000000-0000-4000-8000-000000000001', project_id: id };
  assert.equal(researchJourneyPaperHref(id, paper), '/library?project_id=' + id + '&focus=' + paper.id);
  for (const invalid of [null, { ...paper, project_id: 'other' }, { ...paper, id: '../paper' }, { ...paper, id: [paper.id] }]) assert.equal(researchJourneyPaperHref(id, invalid), null);
  assert.equal(researchJourneyPaperHref('invalid', paper), null);
  assert.ok(read('pages/ResearchJourney.jsx').includes('researchJourneyPaperHref(project.id, paper)'));
});
