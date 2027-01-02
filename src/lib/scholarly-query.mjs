import { exactEuropePmcQuery } from './citation-pubmed-identity.mjs';
// Provider-native Boolean syntax. The original user query remains the ranking
// criterion; retrieval alternatives do not change relevance/acceptance gates.
const STOP = new Set([
  "and",
  "for",
  "from",
  "into",
  "the",
  "this",
  "that",
  "using",
  "with",
  "aware",
  "of",
  "in",
  "on",
  "a",
  "an",
]);
const ALTERNATIVES = Object.freeze({
  ai: [
    "AI",
    '"artificial intelligence"',
    '"machine learning"',
    '"deep learning"',
  ],
  robotics: ["robot*"],
  ageing: ["ageing", "aging", '"older adults"', "elderly"],
  aging: ["aging", "ageing", '"older adults"', "elderly"],
  independent: ["independen*"],
  uncertainty: ["uncertain*", "probabilis*", "stochastic", "confidence"],
  trajectory: ["trajector*", '"motion prediction"', '"path prediction"'],
  prediction: ["predict*"],
  detection: ["detect*", "screen*", "diagnos*"],
  vulnerable: ["vulnerab*", "pedestrian*", "cyclist*"],
  road: ["road", "traffic"],
  users: ["users", "pedestrian*", "cyclist*"],
  trustworthy: ["trustworth*", "responsib*", "ethic*", "fair*", "explainab*"],
});
export function scholarlyQueryTerms(query) {
  return [
    ...new Set(
      String(query)
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) || [],
    ),
  ].filter((term) => !STOP.has(term));
}
// arXiv and Europe PMC require every term. Words that only phrase the request
// ("explain", "find papers about") appear in almost no record, so one of them
// turned a good question into an empty result.
const REQUEST_WORDS = new Set((
  "what which how why when where who is are was were be do does did can could should would will has have i me my we our you your it its " +
  "to by at as about please explain describe define tell show find search give list compare summarize summarise answer write " +
  "sentence sentences brief briefly short simple recent latest paper papers article articles literature publication publications " +
  "studies research evidence review reviews question questions between there any some"
).split(" "));
// How a question connects its topics. Most records on the topic phrase it another way.
const LINKING_WORDS = new Set((
  "effect effects affect affects affected impact impacts influence influences improve improves improving improved help helps cause causes " +
  "increase increases increased decrease decreases decreased reduce reduces reduced role relationship related versus compared"
).split(" "));
/** The words a record must share with a query. Never empty when the query has words. */
export function topicWords(terms) {
  const topic = terms.filter((term) => !REQUEST_WORDS.has(term) && !/^\d{1,2}$/.test(term));
  const core = topic.filter((term) => !LINKING_WORDS.has(term));
  return core.length > 1 ? core : topic.length ? topic : terms;
}
export function buildScholarlyQuery(provider, query) {
  const exact = provider === 'europe_pmc' ? exactEuropePmcQuery(query) : '';
  if (exact) return exact;
  const terms = scholarlyQueryTerms(query);
  if (!terms.length) return query;
  if (provider === "crossref") return terms.join(" ");
  if (!["arxiv", "europe_pmc"].includes(provider)) return query;
  return topicWords(terms)
    .map((term) => {
      const alternatives =
        Object.hasOwn(ALTERNATIVES, term) &&
        (term !== "users" ||
          (terms.includes("vulnerable") && terms.includes("road")))
          ? ALTERNATIVES[term]
          : [`"${term}"`];
      return (
        "(" +
        alternatives
          .map((value) => (provider === "arxiv" ? "all:" + value : value))
          .join(" OR ") +
        ")"
      );
    })
    .join(" AND ");
}
