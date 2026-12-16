/** Serialize operations for one rendered paper/evidence context.
 * An old completion cannot release or modify a newer request's state.
 * Clearing the scope suppresses results; it does not cancel a server write.
 */
export function createPaperEvidenceScope() {
  let active = null;
  const isCurrent = request => Boolean(request && request === active);
  return {
    begin(kind) {
      if (active) return null;
      active = Object.freeze({ kind });
      return active;
    },
    isCurrent,
    finish(request) {
      if (!isCurrent(request)) return false;
      active = null;
      return true;
    },
    cancel(kind) {
      if (active?.kind === kind) active = null;
    },
    clear() { active = null; },
  };
}
