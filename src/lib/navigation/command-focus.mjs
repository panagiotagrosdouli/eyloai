/** Choose a live focus destination without requiring a browser global. */
function canFocus(element) {
  return Boolean(element?.isConnected && typeof element.focus === 'function'
    && typeof element.getClientRects === 'function' && element.getClientRects().length
    && !element.disabled);
}
export function selectCommandReturnFocus({ reason, opener, triggers = [], main }) {
  if (reason === 'handoff') return null;
  if (reason === 'dismiss') {
    if (canFocus(opener)) return opener;
    const visible = triggers.find(canFocus);
    if (visible) return visible;
  }
  return canFocus(main) ? main : null;
}
