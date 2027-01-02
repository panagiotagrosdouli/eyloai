// The starting text of each project template. It says what kind of work this is,
// not what the research is about, so it must never be used as a search topic.
export const PROJECT_TEMPLATE_GOALS = Object.freeze({
  review: 'Conduct a systematic review of the literature to synthesize evidence, identify research gaps, and produce a comprehensive, reproducible analysis.',
  experiment: 'Design and conduct a rigorous controlled experiment to test a hypothesis, collect primary data, and produce statistically validated findings.',
  survey: 'Design, distribute, and analyze a survey to collect primary data from a target population and produce generalizable quantitative or mixed-methods insights.',
  collaboration: 'Coordinate a multi-partner research collaboration, align expertise across institutions or disciplines, and deliver joint outputs including publications and/or shared datasets.',
  translation: 'Translate research findings into an innovative product, service, or startup, advancing the Technology Readiness Level (TRL) from concept to validated prototype or market entry.',
  grant: 'Research, write, and submit a compelling grant application to secure funding for a research or innovation project.',
});
const same = value => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
const KNOWN = new Set(Object.values(PROJECT_TEMPLATE_GOALS).map(same));
export const isTemplateGoal = goal => KNOWN.has(same(goal));
