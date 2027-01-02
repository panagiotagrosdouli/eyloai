const FALLBACK_PATH = '/home';

const ALLOWED_PREFIXES = [
  '/home',
  '/workspace/careers',
  '/workspace/search',
  '/workspace/literature-search',
  '/cv-builder',
  '/research-journey',
  '/research-canvas',
  '/roadmap',
  '/study-planner',
  '/flashcards',
  '/habits',
  '/activity',
  '/search',
  '/research-gaps',
  '/knowledge-graph',
  '/grant-builder',
  '/pitchdeck',
  '/institution',
  '/library',
  '/literature-review',
  '/projects',
  '/researchers',
  '/careers',
  '/discover',
  '/find-researchers',
  '/opportunities',
  '/history',
  '/profile',
  '/settings',
  '/account-deletion',
  '/tools',
  '/collaboration',
  '/automations',
  '/calendar',
  '/notes',
  '/files',
  '/documents',
  '/pdf',
  '/evidence-check',
  '/shared',
  '/life',
  '/study',
  '/learn',
  '/quiz-generator',
  '/time-tracker',
  '/offline',
  '/ideas',
  '/meetings',
  '/radar',
  '/briefing',
  '/foryou',
  '/tasks',
  '/eyra',
  '/notifications',
  '/labs',
  '/voice',
  '/future',
  '/futureme',
  '/battlefield',
  '/dreamteam',
  '/impact',
  '/challenges',
  '/pricing',
];

function decodeCandidate(candidate: string): string | null {
  try {
    return decodeURIComponent(candidate);
  } catch {
    return null;
  }
}

export function getSafeRedirect(
  candidate: string | null | undefined,
  fallback = FALLBACK_PATH,
): string {
  if (!candidate) return fallback;

  // Preserve encoded search delimiters after decoding the outer login URL.
  const raw = candidate.trim();
  const boundary = raw.search(/[?#]/);
  const decoded = decodeCandidate(boundary < 0 ? raw : raw.slice(0, boundary));
  if (!decoded) return fallback;
  if (!decoded.startsWith('/') || decoded.startsWith('//')) return fallback;
  // Authentication must return to a known application workflow, not the public landing.
  // Keep genuine deep links (projects, library, research tools) intact.
  if (decoded === '/' || decoded.startsWith('/?') || decoded.startsWith('/#')) return fallback;
  if (/^[\s]*javascript:/i.test(decoded)) return fallback;
  if (decoded.includes('\\')) return fallback;

  try {
    const parsed = new URL(decoded + (boundary < 0 ? '' : raw.slice(boundary)), 'https://eylo.local');
    if (parsed.origin !== 'https://eylo.local') return fallback;

    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const allowed = ALLOWED_PREFIXES.some((prefix) =>
      parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
    );

    return allowed ? path : fallback;
  } catch {
    return fallback;
  }
}
