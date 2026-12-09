/** Parse a browser-local document draft without trusting its contents or shape. */
export function readDocumentDraft(storage, key, maxCharacters = 200_000) {
  if (!storage || typeof key !== 'string' || !key || !Number.isSafeInteger(maxCharacters) || maxCharacters < 0) return null;
  try {
    const raw = storage.getItem(key);
    if (typeof raw !== 'string') return null;
    const value = JSON.parse(raw);
    if (typeof value?.name !== 'string' || !value.name.trim() || value.name.length > 240
      || typeof value?.body !== 'string' || value.body.length > maxCharacters) return null;
    return { name: value.name, body: value.body };
  } catch {
    // Missing storage, quota/corrupt state and unavailable browser APIs do not block opening the saved file.
    return null;
  }
}

/** Remove only the draft key currently associated with this owner and file. */
export function discardDocumentDraft(storage, key) {
  if (!storage || typeof key !== 'string' || !key) return false;
  try { storage.removeItem(key); return true; }
  catch { return false; }
}
