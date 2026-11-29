/** Apply a saved project only while both the active page and response share its identity. */
export function mergeProjectSaveForOpenProject(current, saved, expectedProjectId) {
  if (!current || !saved || typeof expectedProjectId !== 'string'
    || !expectedProjectId || current.id !== expectedProjectId || saved.id !== expectedProjectId) {
    return current;
  }
  return { ...current, ...saved };
}
