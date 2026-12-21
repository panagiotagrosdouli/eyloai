// Only fixed codes leave this classifier. Browser errors may include private URLs.
export function routeFailureCode(error, online) {
  if (online === false) return 'EYLO-OFFLINE';
  try {
    if (error?.name === 'ChunkLoadError' || (typeof error?.message === 'string'
      && /failed to fetch dynamically imported module|loading chunk .* failed|importing a module script failed/i.test(error.message))) {
      return 'EYLO-MODULE';
    }
  } catch {
    // Even an exception with a throwing getter must reach the recovery screen.
  }
  return 'EYLO-RENDER';
}
