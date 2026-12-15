/** Serialize presentation generation and import; canceled or superseded work
 * must never replace a currently displayed deck. Aborting a client request
 * does not guarantee that an upstream service stops processing it. */
export function createPitchDeckOperationGate() {
  let current = null;
  return {
    busy() { return current !== null; },
    begin() {
      if (current) return null;
      current = new AbortController();
      return current;
    },
    isCurrent(operation) {
      return Boolean(operation && operation === current && !operation.signal.aborted);
    },
    finish(operation) {
      if (!operation || operation !== current) return false;
      current = null;
      return true;
    },
    cancel() {
      const canceled = current;
      current = null;
      canceled?.abort();
    },
  };
}
