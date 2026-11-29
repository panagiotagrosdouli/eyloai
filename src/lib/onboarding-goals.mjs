export const STARTER_GOALS = Object.freeze([
  Object.freeze({
    id: 'research',
    label: 'Explore a research question',
    title: 'Explore my first research question',
    area: 'research',
    taskTitle: 'Choose one research question to explore',
    taskDescription: 'Write one focused question you want to investigate, then open EYLO Search to find a starting source.',
    taskKind: 'task',
    href: '/search',
  }),
  Object.freeze({
    id: 'study',
    label: 'Plan a study session',
    title: 'Plan my first study session',
    area: 'study',
    taskTitle: 'Plan a first study session',
    taskDescription: 'Choose one topic and a realistic time to study it. EYLO does not schedule this session automatically.',
    taskKind: 'study',
    href: '/study-planner',
  }),
  Object.freeze({
    id: 'organize',
    label: 'Organize my next steps',
    title: 'Organize my next steps',
    area: 'personal',
    taskTitle: 'Write down one next step',
    taskDescription: 'Add one concrete action that would make progress on your current priority.',
    taskKind: 'task',
    href: '/life',
  }),
]);

export function findStarterGoal(id) {
  return STARTER_GOALS.find(goal => goal.id === id) || null;
}
