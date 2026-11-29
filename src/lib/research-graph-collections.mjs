export const GRAPH_COLLECTION_LIMIT = 250;
const SOURCES = [
  ["papers", "SavedPaper", "-created_date"],
  ["researchers", "SavedResearcher", "-created_date"],
  ["projects", "Project", "-updated_date"],
  ["notes", "Note", "-updated_date"],
  ["tasks", "LifeTask", "-updated_date"],
];

/** Read-only canonical collections. The repository validates the expected owner
 * against Auth and the raw PostgreSQL user_id before flattening JSONB records. */
export async function loadResearchGraphCollections({ entities, ownerId, supabase = null }) {
  if (typeof ownerId !== "string" || !ownerId.trim())
    throw new Error("Sign in to load your research graph.");
  /** @type {Array<[string, () => Promise<unknown[]>]>} */
  const requests = SOURCES.map(([name, entity, sort]) => [name, async () => {
      const rows = await entities[entity].list(
        sort,
        GRAPH_COLLECTION_LIMIT + 1,
        ownerId,
      );
      if (!Array.isArray(rows)) throw new Error("Invalid collection response.");
      return rows;
    }]);
  if (supabase) {
    const loadOwnedRows = async (table, columns, dateColumn, ascending = false) => {
      const { data, error } = await supabase.from(table).select(columns).eq("user_id", ownerId).order(dateColumn, { ascending }).limit(GRAPH_COLLECTION_LIMIT + 1);
      if (error) throw error;
      if (!Array.isArray(data) || data.some((row) => row?.user_id !== ownerId)) throw new Error("Invalid owner-scoped graph collection.");
      return data;
    };
    requests.push(["courses", () => loadOwnedRows("learning_courses", "id,user_id,title,subject,description,source_note_id,updated_at", "updated_at")]);
    requests.push(["lessons", () => loadOwnedRows("learning_lessons", "id,user_id,course_id,title,objective,quiz_id,position", "position", true)]);
  }
  const results = await Promise.allSettled(requests.map(([, loadRows]) => loadRows()));
  const collections = {},
    unavailable = [],
    truncated = [];
  if (!supabase) { collections.courses = []; collections.lessons = []; }
  results.forEach((result, index) => {
    const name = requests[index][0];
    if (result.status === "rejected") {
      collections[name] = [];
      unavailable.push(name);
      return;
    }
    if (result.value.length > GRAPH_COLLECTION_LIMIT) truncated.push(name);
    collections[name] = result.value.slice(0, GRAPH_COLLECTION_LIMIT);
  });
  return {
    collections,
    unavailable,
    truncated,
    allUnavailable: unavailable.length === requests.length,
  };
}
