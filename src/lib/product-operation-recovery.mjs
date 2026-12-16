export const PRODUCT_OPERATION_PREFIX = "eylo:product-operation:";
const uuid = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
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
  // Derive the expected task count from the same saved draft used to bind
  // the retry identity. Store no additional source text in sessionStorage.
  const expectedTasks = tool === "workflows" && typeof record.steps === "string"
    ? record.steps.split("\n").filter(step => step.trim()).length : null;
  if (tool === "workflows" && (!Number.isSafeInteger(expectedTasks) || expectedTasks < 1 || expectedTasks > 20))
    throw new Error("Invalid workflow steps.");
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
