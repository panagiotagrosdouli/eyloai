/* Shared role journeys for the public guide and the private workspace.
   These are product paths, not claims about academic progress or quality. */
export const PERSONA_JOURNEYS = Object.freeze({
  student: {
    label: 'Student',
    audience: 'Build confidence from your first question to a clear submission or thesis direction.',
    stages: [
      { label: 'Choose a question', detail: 'Turn a broad subject into a focused research question.', action: 'Start a search', href: '/search' },
      { label: 'Learn the foundations', detail: 'Study concepts and keep explanations beside the sources that support them.', action: 'Open Learn', href: '/learn' },
      { label: 'Build an evidence base', detail: 'Save papers, compare findings and keep a reading trail.', action: 'Open Library', href: '/library' },
      { label: 'Make your first draft', detail: 'Write notes, an outline or a research document without losing context.', action: 'Start writing', href: '/documents/new' },
      { label: 'Review the next step', detail: 'Turn your work into a manageable plan with dates and tasks you control.', action: 'Plan next steps', href: '/life' },
    ],
  },
  masters: {
    label: "Master's student",
    audience: 'Move from coursework into a defensible research direction and methodology.',
    stages: [
      { label: 'Frame the problem', detail: 'Record scope, terms and a question that can be investigated.', action: 'Create a project', href: '/projects?new=1' },
      { label: 'Map the literature', detail: 'Find recent work, inspect original records and save the strongest evidence.', action: 'Map literature', href: '/search' },
      { label: 'Test the gap', detail: 'Compare selected papers for limitations and open questions requiring human review.', action: 'Find research gaps', href: '/research-gaps' },
      { label: 'Document the method', detail: 'Keep databases, queries, criteria and screening decisions reproducible.', action: 'Open review protocol', href: '/literature-review' },
      { label: 'Prepare the proposal', detail: 'Assemble a reviewable proposal and an author-controlled workplan.', action: 'Open project', href: '/projects' },
    ],
  },
  phd: {
    label: 'Researcher / PhD',
    audience: 'Protect the thread from frontier evidence through an original contribution and publication plan.',
    stages: [
      { label: 'Define the contribution', detail: 'Clarify the problem, scope and outcome before collecting more evidence.', action: 'Open research journey', href: '/research-journey' },
      { label: 'Map the frontier', detail: 'Compare active approaches, groups and evidence clusters around your topic.', action: 'Explore the landscape', href: '/labs/research-landscape' },
      { label: 'Validate the gap', detail: 'Review contradictions, limitations and what your current sample can actually support.', action: 'Review research gaps', href: '/research-gaps' },
      { label: 'Execute the workplan', detail: 'Keep methods, records, decisions and next actions connected to the project.', action: 'Open projects', href: '/projects' },
      { label: 'Publish and fund', detail: 'Prepare a sourced publication or inspect official opportunities and calls.', action: 'Explore funding', href: '/opportunities' },
    ],
  },
  professor: {
    label: 'Professor / educator',
    audience: 'Coordinate teaching, lab direction, collaborators and funding in one evidence-aware workspace.',
    stages: [
      { label: 'Set the agenda', detail: 'Define the research or teaching question and the decision it should support.', action: 'Create a project', href: '/projects?new=1' },
      { label: 'Build the evidence base', detail: 'Organize papers, researchers and opportunities around a shared question.', action: 'Open Library', href: '/library' },
      { label: 'Build the team', detail: 'Explore researchers and collaboration fit without treating profiles as endorsements.', action: 'Find researchers', href: '/researchers' },
      { label: 'Find the right call', detail: 'Review official funding records and extract requirements for human confirmation.', action: 'Review opportunities', href: '/opportunities' },
      { label: 'Direct and review', detail: 'Keep briefings, decisions, student work and lab next steps visible.', action: 'Open briefing', href: '/briefing' },
    ],
  },
  founder: {
    label: 'Research founder',
    audience: 'Turn research evidence into a validated direction, team and responsible execution plan.',
    stages: [
      { label: 'Frame the opportunity', detail: 'State the problem and the evidence you need before making a product claim.', action: 'Start a project', href: '/projects?new=1' },
      { label: 'Map the evidence', detail: 'Search publications and save the records that support or challenge your assumptions.', action: 'Discover evidence', href: '/search' },
      { label: 'Test the pathway', detail: 'Compare scenarios, impact assumptions and remaining uncertainties.', action: 'Plan a scenario', href: '/labs/scenario' },
      { label: 'Find people and calls', detail: 'Explore collaborators, roles and relevant official opportunities.', action: 'Find collaborators', href: '/researchers' },
      { label: 'Review the case', detail: 'Keep decisions, sources and next actions together for the team.', action: 'Open project', href: '/projects' },
    ],
  },
  organization: {
    label: 'Institution / research team',
    audience: 'Create a shared view of evidence, partnerships and responsible innovation decisions.',
    stages: [
      { label: 'Define the question', detail: 'Agree on the decision, scope and evidence needed by the team.', action: 'Create a project', href: '/projects?new=1' },
      { label: 'Discover the field', detail: 'Map publications, researchers and institutions around the strategic topic.', action: 'Explore researchers', href: '/researchers' },
      { label: 'Compare options', detail: 'Review opportunities, challenges and scenarios with explicit uncertainty.', action: 'Open challenges', href: '/challenges' },
      { label: 'Coordinate the work', detail: 'Keep meetings, decisions, documents and tasks connected to the project.', action: 'Open workspace', href: '/projects' },
      { label: 'Review impact', detail: 'Record assumptions, pathways and follow-up actions without overstating results.', action: 'Open impact review', href: '/labs/impact' },
    ],
  },
});

export const PERSONA_JOURNEY_ORDER = Object.freeze(['student', 'masters', 'phd', 'professor', 'founder', 'organization']);

export function getPersonaJourney(userType) {
  return PERSONA_JOURNEYS[userType] || PERSONA_JOURNEYS.phd;
}
