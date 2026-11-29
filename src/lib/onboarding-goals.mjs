export const STARTER_GOALS = Object.freeze([
  Object.freeze({
    id: 'research',
    label: 'Explore a research question',
    title: 'Explore my first research question',
    area: 'research',
    href: '/search',
  }),
  Object.freeze({
    id: 'study',
    label: 'Plan a study session',
    title: 'Plan my first study session',
    area: 'study',
    href: '/study-planner',
  }),
  Object.freeze({
    id: 'organize',
    label: 'Organize my next steps',
    title: 'Organize my next steps',
    area: 'personal',
    href: '/life',
  }),
]);

export function findStarterGoal(id) {
  return STARTER_GOALS.find(goal => goal.id === id) || null;
}
