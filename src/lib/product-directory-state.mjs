const RECENT_LIMIT = 8;
const STORAGE_PREFIX = 'eylo:tool-directory:v1:';

function safeStorage() {
  try { return globalThis.localStorage; }
  catch { return null; }
}

export const EMPTY_DIRECTORY_STATE = Object.freeze({ favorites: [], recent: [] });

function allowedSlugSet(items) {
  return new Set((items || []).map(item => item?.slug).filter(slug => typeof slug === 'string'));
}

function cleanList(value, allowed, limit) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(slug => typeof slug === 'string' && allowed.has(slug)))].slice(0, limit);
}

export function readDirectoryState(userId, items, storage = safeStorage()) {
  if (typeof userId !== 'string' || !userId || !storage) return { favorites: [], recent: [] };
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_PREFIX + encodeURIComponent(userId)) || '{}');
    const allowed = allowedSlugSet(items);
    return {
      favorites: cleanList(parsed.favorites, allowed, allowed.size),
      recent: cleanList(parsed.recent, allowed, RECENT_LIMIT),
    };
  } catch {
    return { favorites: [], recent: [] };
  }
}

export function writeDirectoryState(userId, state, items, storage = safeStorage()) {
  if (typeof userId !== 'string' || !userId || !storage) return false;
  const allowed = allowedSlugSet(items);
  const safeState = {
    favorites: cleanList(state?.favorites, allowed, allowed.size),
    recent: cleanList(state?.recent, allowed, RECENT_LIMIT),
  };
  try {
    storage.setItem(STORAGE_PREFIX + encodeURIComponent(userId), JSON.stringify(safeState));
    return true;
  } catch {
    return false;
  }
}

export function removeDirectoryState(userId, storage = safeStorage()) {
  if (typeof userId !== 'string' || !userId || !storage) return false;
  try {
    storage.removeItem(STORAGE_PREFIX + encodeURIComponent(userId));
    return true;
  } catch {
    return false;
  }
}

export function recordRecentTool(state, slug) {
  const recent = [...new Set((state?.recent || []).filter(item => typeof item === 'string' && item !== slug))];
  return { favorites: [...(state?.favorites || [])], recent: [slug, ...recent].slice(0, RECENT_LIMIT) };
}

export function toggleFavoriteTool(state, slug) {
  const favorites = cleanList(state?.favorites, new Set([...(state?.favorites || []), slug]), Number.MAX_SAFE_INTEGER);
  return {
    favorites: favorites.includes(slug) ? favorites.filter(item => item !== slug) : [...favorites, slug],
    recent: [...(state?.recent || [])],
  };
}

export function recommendRelatedTools(items, state, limit = 3) {
  const recent = allowedSlugSet(items);
  const firstRecent = (state?.recent || []).find(slug => recent.has(slug));
  const firstFavorite = (state?.favorites || []).find(slug => recent.has(slug));
  const anchorSlug = firstRecent || firstFavorite;
  const anchor = (items || []).find(item => item.slug === anchorSlug);
  if (!anchor) return [];
  const used = new Set([...(state?.recent || []), ...(state?.favorites || [])]);
  return (items || []).filter(item => item.category === anchor.category && !used.has(item.slug)).slice(0, limit);
}
