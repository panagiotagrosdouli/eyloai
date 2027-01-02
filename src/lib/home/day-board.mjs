// What a researcher needs in the morning, read from their own rows. Nothing is estimated.
import { scholarlyQueryTerms } from '../scholarly-query.mjs';
import { englishTopic } from '../eyra-retrieval-plan.mjs';
import { isTemplateGoal } from '../project-template-goals.mjs';

const text = value => (typeof value === 'string' ? value.trim() : '');
const DAY = /^\d{4}-\d{2}-\d{2}/;
const FILLER = new Set(['how', 'does', 'do', 'did', 'what', 'which', 'why', 'when', 'where', 'who', 'is', 'are', 'was', 'were', 'be', 'can', 'could', 'should', 'would', 'will', 'to', 'by', 'at', 'as', 'or', 'it', 'its', 'my', 'our', 'their', 'between', 'about', 'effect', 'effects', 'affect', 'affects', 'study', 'project', 'research', 'review', 'thesis', 'want', 'understand', 'explore']);

export const localDay = (date = new Date()) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

/** Late tasks first, then today's tasks and meetings, then what comes in the next seven days. */
export function buildDay({ tasks = [], meetings = [] } = {}, now = new Date()) {
  const today = localDay(now);
  const week = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  const rows = [
    ...tasks.filter(task => task && !['done', 'completed', 'cancelled'].includes(task.status) && DAY.test(text(task.due_date))).map(task => ({
      key: `task:${task.id}`, kind: 'Task', title: text(task.title) || 'Untitled task', day: task.due_date.slice(0, 10), time: '', to: '/life',
    })),
    ...meetings.filter(meeting => meeting && !['completed', 'cancelled'].includes(meeting.status) && DAY.test(text(meeting.date)) && meeting.date.slice(0, 10) >= today).map(meeting => ({
      key: `meeting:${meeting.id}`, kind: 'Meeting', title: text(meeting.title) || 'Untitled meeting', day: meeting.date.slice(0, 10), time: text(meeting.time), to: '/meetings',
    })),
  ].filter(row => row.day <= week)
    .map(row => ({ ...row, when: row.day < today ? 'late' : row.day === today ? 'today' : 'soon' }));
  return rows.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
}

/** The few words of a project's question worth sending to a public index, or an empty string. */
export function projectSearchTerms(project) {
  const from = value => scholarlyQueryTerms(englishTopic(text(value)) || text(value)).filter(term => term.length > 2 && !FILLER.has(term)).slice(0, 6);
  const goal = isTemplateGoal(project?.goal) ? [] : from(project?.goal);
  return (goal.length >= 2 ? goal : from(project?.title)).join(' ');
}

export const recentSince = (now = new Date(), days = 45) => localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** Task deadlines and meetings of one month, so the calendar shows every date the researcher set. */
export function datesInMonth({ tasks = [], meetings = [] } = {}, year, month) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  return [
    ...tasks.filter(task => task && task.kind !== 'habit' && text(task.due_date).startsWith(prefix)).map(task => ({ key: `task:${task.id}`, kind: 'Task', done: task.status === 'done', title: text(task.title) || 'Untitled task', day: task.due_date.slice(0, 10), time: '', to: `/life?focus=${encodeURIComponent(task.id)}` })),
    ...meetings.filter(meeting => meeting && text(meeting.date).startsWith(prefix)).map(meeting => ({ key: `meeting:${meeting.id}`, kind: 'Meeting', done: meeting.status === 'completed', title: text(meeting.title) || 'Untitled meeting', day: meeting.date.slice(0, 10), time: text(meeting.time), to: '/meetings' })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
}
