import { DIRECTORY, directoryKeywordsByPath, normalizeNavigationText, scoreNavigationSearch } from './product-directory.mjs';
import { RESEARCH_STEPS } from './research-steps.mjs';
export { RESEARCH_STEPS };

// Search the tool directory by user intent, group, and common research terms.
// Keep this pure so the same behavior can be checked without a browser.
const TOOL_ALIASES = {
  '/research-gaps': ['research gap', 'evidence gap', 'κενο', 'ερευνητικο κενο'],
  '/literature-review': ['systematic review', 'prisma', 'bibliography', 'βιβλιογραφια'],
  '/labs/data': ['csv', 'dataset', 'data analysis', 'δεδομενα'],
  '/opportunities': ['grant', 'funding', 'χρηματοδοτηση'],
  '/library': ['saved papers', 'references', 'πηγες'],
  '/study-planner': ['study schedule', 'διαβασμα'],
};

const stepsByPath = new Map(RESEARCH_STEPS.map(([step, action, path]) => [path, step + ' ' + action]));

const keywordsByPath = directoryKeywordsByPath(DIRECTORY);

export function filterToolGroups(groups, rawQuery) {
  if (!normalizeNavigationText(rawQuery)) return groups;
  return groups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      const searchable = [
        group.section, group.description, item.label, item.desc,
        item.badge, ...(Object.hasOwn(TOOL_ALIASES, item.path) ? TOOL_ALIASES[item.path] : []),
        keywordsByPath.get(item.path), stepsByPath.get(item.path),
      ].join(' ');
      return scoreNavigationSearch(searchable, rawQuery) > 0;
    }),
  })).filter(group => group.items.length > 0);
}
