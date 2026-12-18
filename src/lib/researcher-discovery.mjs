const OPENALEX_AUTHOR_ID = /^https:\/\/openalex\.org\/A\d+$/i;

/** @typedef {{ searchPeople: (topic: string, limit: number, options: { throwOnError: boolean, page: number, country: string, includeAllAuthors?: boolean, signal?: AbortSignal }) => Promise<(Array<object> & { hasMore?: boolean })>, page?: number, country?: string, signal?: AbortSignal, perQuery?: number, includeAllAuthors?: boolean }} ResearcherDiscoveryOptions */

/**
 * Discover people from the actual publications matching a topic. Author-name
 * search is a poor fit for topic requests and can return zero even when
 * matching works have many named authors. Keeping this orchestration on the
 * works path avoids duplicating provider calls through the author fallback.
 * @param {string[]} searches
 * @param {ResearcherDiscoveryOptions} options
 */
export async function searchResearcherCandidates(searches, options) {
  const { searchPeople, page = 1, country = '', signal, perQuery = 18, includeAllAuthors = false } = options;
  if (typeof searchPeople !== 'function') throw new TypeError('A publication researcher search function is required.');

  const topics = [...new Set((Array.isArray(searches) ? searches : [])
    .filter(value => typeof value === 'string')
    .map(value => value.trim().slice(0, 120))
    .filter(value => value.length >= 3))].slice(0, 3);
  if (!topics.length) return { results: [], hasMore: false, partial: false };

  // OpenAlex requests share one coordinated slot across all OpenAlex provider
  // endpoints. Parallel topic queries can therefore reject each other with a
  // coordination 429. Await each topic in order and retain successful pages
  // when a later request is rate limited or unavailable.
  const outcomes = [];
  for (const topic of topics) {
    if (signal?.aborted) throw signal.reason;
    try {
      outcomes.push({
        status: 'fulfilled',
        value: await searchPeople(topic, perQuery, {
          throwOnError: true,
          page,
          country,
          includeAllAuthors,
          signal,
        }),
      });
    } catch (reason) {
      if (signal?.aborted) throw reason;
      outcomes.push({ status: 'rejected', reason });
    }
  }
  const successful = outcomes.filter(outcome => outcome.status === 'fulfilled');
  if (!successful.length) throw new Error('OpenAlex publication researcher queries failed.');

  const seen = new Set();
  const results = [];
  for (const outcome of successful) {
    const people = Array.isArray(outcome.value) ? outcome.value : [];
    for (const person of people) {
      const id = String(person?.id || person?.openalex_id || '');
      if (!OPENALEX_AUTHOR_ID.test(id) || seen.has(id)) continue;
      seen.add(id);
      results.push(person);
    }
  }

  return {
    results: includeAllAuthors ? results : results.slice(0, 25),
    hasMore: successful.some(outcome => outcome.value?.hasMore === true),
    partial: successful.length !== outcomes.length,
  };
}
