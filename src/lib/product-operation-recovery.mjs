export const PRODUCT_OPERATION_PREFIX = "eylo:product-operation:";
const uuid = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function parseWorkflowTaskTitles(value) {
  const invalid = () => new Error("Invalid workflow steps. Use between 1 and 20 nonempty task titles, at most 160 characters each.");
  if (typeof value !== "string" || value.length > 6000 || value.includes("\0")) throw invalid();
  const titles = [];
  for (const line of value.split("\n")) {
    // Match the database RPC's btrim(step, E' \\t\\r') exactly.
    const sqlTitle = line.replace(/^[ \t\r]+|[ \t\r]+$/g, "");
    if (sqlTitle !== line.trim()) throw new Error("Invalid workflow steps. Remove unsupported whitespace at the beginning or end of each title.");
    if (!sqlTitle) continue;
    if (sqlTitle.length > 160) throw invalid();
    titles.push(sqlTitle);
    if (titles.length > 20) throw invalid();
  }
  if (!titles.length) throw invalid();
  return titles;
}

export async function pendingProductOperation(
  storage,
  ownerId,
  projectId,
  tool,
  record,
) {
  if (
    !uuid(ownerId) ||
    !uuid(projectId) ||
    !uuid(record?.id) ||
    !["workflows", "studio", "conferences"].includes(tool)
  )
    throw new Error("Invalid operation identity.");
  // Bind the receipt to the exact titles shown in the validated preview.
  const expectedTasks = tool === "workflows" ? parseWorkflowTaskTitles(record.steps).length : null;
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(record)),
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const key = `${PRODUCT_OPERATION_PREFIX}${ownerId}:${projectId}:${tool}:${record.id}`;
  let prior;
  try {
    const raw = storage.getItem(key);
    if (raw) prior = JSON.parse(raw);
  } catch {
    throw new Error(
      "Pending operation metadata cannot be read. Review confirmed results before clearing it.",
    );
  }
  if (prior) {
    if (!uuid(prior.id) || prior.digest !== digest)
      throw new Error(
        "A previous operation is pending for a different draft. Review confirmed results before clearing the pending operation.",
      );
    return { id: prior.id, digest, key, expectedTasks };
  }
  const created = { id: crypto.randomUUID(), digest };
  try {
    storage.setItem(key, JSON.stringify(created));
  } catch {
    throw new Error(
      "This action needs browser-tab recovery storage to protect retries.",
    );
  }
  return { ...created, key, expectedTasks };
}
export function verifyProductOperationResult(tool, operation, result) {
  if (!["workflows", "studio", "conferences"].includes(tool) || !uuid(operation?.id)
    || !result || typeof result !== "object" || Array.isArray(result) || result.id !== operation.id)
    throw new Error("The server did not confirm this operation identity.");
  if (
    tool === "workflows" &&
    (!Array.isArray(result.task_ids) ||
      !result.task_ids.length ||
      result.task_ids.length > 20 ||
      !Number.isSafeInteger(operation.expectedTasks) ||
      result.task_ids.length !== operation.expectedTasks ||
      Array.from(result.task_ids).some((id) => !uuid(id)) ||
      new Set(result.task_ids.map(id => id.toLowerCase())).size !== result.task_ids.length)
  )
    throw new Error("The server did not confirm the created tasks.");
  if (tool !== "workflows" && result.tool !== tool)
    throw new Error("The server confirmed a different action.");
  return result;
}
