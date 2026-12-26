import { DIRECTORY, normalizeNavigationText } from './product-directory.mjs';

export function suggestInterestTools(interests) {
  if (typeof interests !== 'string') return [];
  const words = normalizeNavigationText(interests).split(' ').filter(Boolean);
  const groups = [
    { pattern: /^(robot|engineer|mechanic|physics|math|comput|software|ρομποτ|μηχαν|φυσικ|μαθηματ|πληροφορ)/, slugs: ['data-lab', 'scenario-planner', 'research-landscape', 'projects'] },
    { pattern: /^(medic|clinic|biolog|neuro|health|chem|ιατρ|βιολογ|νευρο|χημ)/, slugs: ['literature-review', 'data-lab', 'research-gaps', 'research-discovery'] },
    { pattern: /^(law|legal|histor|philosoph|literatur|humanit|νομικ|ιστορ|φιλοσοφ|φιλολογ)/, slugs: ['research-discovery', 'literature-review', 'document-editor', 'knowledge-graph'] },
    { pattern: /^(econom|business|financ|management|οικονομ|διοικη)/, slugs: ['scenario-planner', 'data-lab', 'impact-review', 'projects'] },
  ];
  const slugs = [...new Set(groups.filter(group => words.some(word => group.pattern.test(word))).flatMap(group => group.slugs))];
  return slugs.map(slug => DIRECTORY.find(item => item.slug === slug)).filter(Boolean).slice(0, 8);
}
