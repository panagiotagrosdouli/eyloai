/** Declarative tool exposure only. Server-side owner/RLS/intent checks remain authoritative. */
export const PROJECT_TOOLS = [
  {
    type: 'function',
    name: 'project.list',
    description: 'List the authenticated user’s projects. Use when a request asks about their existing projects.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'project.get',
    description: 'Read one project by its UUID from the authenticated user’s workspace.',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'project.create',
    description: 'Create a project in the authenticated user’s workspace when they explicitly ask EYRA to create one.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        goal: { type: 'string' },
        milestones: { type: 'string' },
        tasks: { type: 'string' },
      },
      required: ['title', 'description', 'goal', 'milestones', 'tasks'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'notes.list',
    description: 'List the authenticated user’s private notes with title and bounded preview.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'tasks.list',
    description: 'List the authenticated user’s life tasks with status and due date.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'goals.list',
    description: 'List the authenticated user’s private goals with area, status, and target date.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'habits.list',
    description: 'List the authenticated user’s private habits and due dates.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'time.list_entries',
    description: 'List recent time tracking entries from the authenticated user’s workspace, including whether a timer is still running.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'calendar.list_events',
    description: 'List the authenticated user’s calendar events.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'meetings.list',
    description: 'List recent meetings from the authenticated user’s private workspace.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'notifications.list',
    description: 'List recent private workspace notifications with read and dismissed status.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'teams.list',
    description: 'List teams the authenticated user owns or belongs to, returning only team names and the user’s own role.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'memory.search',
    description: 'Search optional, user-authored long-term EYRA memories only when consent is enabled. Use a short 2–200 character query; equivalent concepts in different languages may be separated with uppercase OR. These are assertions for personalization, not verified evidence.',
    parameters: {
      type: 'object', properties: { query: { type: 'string' } },
      required: ['query'], additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'learning.list_flashcard_decks',
    description: 'Read the authenticated user’s saved flashcard decks.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'learning.list_lessons',
    description: 'List at most 30 private lesson outlines for an owned course; metadata and objectives only, never full lesson content.',
    parameters: {
      type: 'object', properties: { course_id: { type: 'string' } },
      required: ['course_id'], additionalProperties: false,
    }, strict: true,
  },
  {
    type: 'function',
    name: 'learning.list_progress',
    description: 'Read up to 30 own lesson completion statuses for an owned course. No quiz answers or private grader outputs.',
    parameters: {
      type: 'object', properties: { course_id: { type: 'string' } },
      required: ['course_id'], additionalProperties: false,
    }, strict: true,
  },
  {
    type: 'function',
    name: 'learning.list_courses',
    description: 'List the authenticated user’s own learning courses; read-only metadata, not lesson content.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'learning.list_quizzes',
    description: 'List the authenticated user’s own quizzes; read-only quiz metadata, not questions or grades.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'notes.search',
    description: 'Search the user’s private notes by text in pages of up to 50 records. Use an empty cursor to start and next_cursor to continue; returns matching metadata and short previews.',
    parameters: {
      type: 'object', properties: { query: { type: 'string' }, cursor: { type: 'string' } },
      required: ['query', 'cursor'], additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'library.search_papers',
    description: 'Search all of the user’s saved paper metadata by title, author or DOI in pages of up to 50 records. Use an empty cursor to start and next_cursor to continue; no external full-text access.',
    parameters: {
      type: 'object', properties: { query: { type: 'string' }, cursor: { type: 'string' } },
      required: ['query', 'cursor'], additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'funding.list_saved_opportunities',
    description: 'Read saved funding opportunities from the authenticated user’s workspace; do not infer they remain open.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'research.list_saved_researchers',
    description: 'Read researchers previously saved by the authenticated user; saved records do not prove current affiliation.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'research.search_publications',
    description: 'Search real scholarly bibliographic records in Crossref. Results are metadata, not evidence from full text.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'research.lookup_doi',
    description: 'Retrieve actual publication metadata from Crossref using a DOI. Metadata is not full-text evidence.',
    parameters: {
      type: 'object',
      properties: { doi: { type: 'string' } },
      required: ['doi'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'library.list_papers',
    description: 'List saved papers in the authenticated user’s Library when they ask what papers they saved.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    type: 'function',
    name: 'library.save_paper',
    description: 'Save a DOI identified paper to the authenticated user’s Library when they explicitly ask to save it.',
    parameters: {
      type: 'object',
      properties: {
        doi: { type: 'string' },
        title: { type: 'string' },
      },
      required: ['doi', 'title'],
      additionalProperties: false,
    },
    strict: true,
  },
];

const PROVIDER_NAME_TO_CANONICAL = new Map(PROJECT_TOOLS.map(({ name }) => [name.replaceAll('.', '_'), name]));
if (PROVIDER_NAME_TO_CANONICAL.size !== PROJECT_TOOLS.length) {
  throw new Error('EYRA provider tool names must be unique after normalization.');
}

export function toProviderToolName(name) {
  const providerName = String(name).replaceAll('.', '_');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(providerName)) {
    throw new TypeError('EYRA tool name is invalid for the model provider.');
  }
  return providerName;
}

export function fromProviderToolName(name) {
  return PROVIDER_NAME_TO_CANONICAL.get(name) || name;
}

export function toProviderTools(tools) {
  return tools.map(tool => ({ ...tool, name: toProviderToolName(tool.name) }));
}

