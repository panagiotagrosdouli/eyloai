// Explicit coverage inventory, not an authorization or dispatch registry.
// A mapping denotes a declared server function covering part of a product surface.
// Queue candidates are policy-only; no background execution is activated here.
const links=Object.freeze({
  "projects": [
    "project.list",
    "project.get",
    "project.create"
  ],
  "life-tasks": [
    "tasks.list"
  ],
  "goals": [
    "goals.list"
  ],
  "habits": [
    "habits.list"
  ],
  "time-tracker": [
    "time.list_entries"
  ],
  "calendar": [
    "calendar.list_events"
  ],
  "meetings": [
    "meetings.list"
  ],
  "notifications": [
    "notifications.list"
  ],
  "teams": [
    "teams.list"
  ],
  "notes": [
    "notes.list",
    "notes.search"
  ],
  "flashcards": [
    "learning.list_flashcard_decks"
  ],
  "learn": [
    "learning.list_courses",
    "learning.list_lessons",
    "learning.list_progress"
  ],
  "quiz-generator": [
    "learning.list_quizzes"
  ],
  "library": [
    "library.list_papers",
    "library.search_papers",
    "library.save_paper",
    "funding.list_saved_opportunities",
    "research.list_saved_researchers"
  ],
  "research-discovery": [
    "research.search_publications",
    "research.lookup_doi"
  ]
});
const queue=new Set(["project.list","tasks.list","calendar.list_events","library.list_papers"]);
const writes=new Set(["project.create","library.save_paper"]);
export function buildToolCoverage(directory,registry){
  if(!Array.isArray(directory)||!Array.isArray(registry))throw Error('INVALID_CATALOG');
  const slugs=new Set(),names=new Set();
  for(const entry of directory){if(typeof entry?.slug!=='string'||!entry.slug||slugs.has(entry.slug))throw Error('INVALID_DIRECTORY_SLUG');slugs.add(entry.slug);}
  for(const entry of registry){if(typeof entry?.name!=='string'||!entry.name||names.has(entry.name))throw Error('INVALID_REGISTRY_NAME');names.add(entry.name);}
  for(const [slug,tools] of Object.entries(links)){if(!slugs.has(slug)||tools.some(t=>!names.has(t)))throw Error('STALE_COVERAGE_MAPPING');}
  const mapped=new Set();
  const entries=directory.map(({slug})=>{
    const tools=Object.hasOwn(links,slug)?links[slug]:[];
    tools.forEach(t=>mapped.add(t));
    return {slug,coverage:tools.length?'declared_partial':'not_mapped',tools:tools.map(name=>({name,kind:writes.has(name)?'write_requires_confirmation':'read',queuePolicyCandidate:queue.has(name)}))};
  });
  return {directoryEntries:entries.length,mappedEntries:entries.filter(e=>e.tools.length).length,unmappedEntries:entries.filter(e=>!e.tools.length).length,declaredFunctions:names.size,mappedFunctions:mapped.size,unmappedFunctions:[...names].filter(n=>!mapped.has(n)).sort(),entries};
}
