import { calendarDayIndex } from './workload-overview.mjs';

/** Aggregate only loaded records belonging to the current owner. Never schedule or mutate goals. */
export function summarizeGoalMilestones(goals, owner, today) {
  const day = calendarDayIndex(today);
  if (typeof owner !== 'string' || !owner || day === null || !Array.isArray(goals) || goals.length > 2000) throw new Error('Goal overview unavailable.');
  const result = { active: 0, paused: 0, completed: 0, overdueTargets: 0, activeWithoutMilestones: 0, activeMilestonesDone: 0, activeMilestonesOpen: 0, overdueMilestones: 0, upcomingMilestones: 0, undatedMilestones: 0, invalidDates: 0 };
  const ids = new Set();
  for (const goal of goals) {
    if (typeof goal?.id !== 'string' || !goal.id || ids.has(goal.id) || goal.user_id !== owner
      || !['active', 'paused', 'completed'].includes(goal.status) || !Array.isArray(goal.milestones) || goal.milestones.length > 50) throw new Error('Ambiguous goal records.');
    ids.add(goal.id);
    result[goal.status]++;
    const milestoneIds = new Set();
    for (const milestone of goal.milestones) {
      if (typeof milestone?.id !== 'string' || !milestone.id || milestoneIds.has(milestone.id.toLowerCase()) || typeof milestone.complete !== 'boolean') throw new Error('Ambiguous milestone records.');
      milestoneIds.add(milestone.id.toLowerCase());
    }
    if (goal.status !== 'active') continue;
    if (goal.target_date != null && goal.target_date !== '') {
      const target = calendarDayIndex(goal.target_date);
      if (target === null) result.invalidDates++;
      else if (target < day) result.overdueTargets++;
    }
    if (!goal.milestones.length) result.activeWithoutMilestones++;
    for (const milestone of goal.milestones) {
      if (milestone.complete) { result.activeMilestonesDone++; continue; }
      result.activeMilestonesOpen++;
      if (milestone.due_date == null || milestone.due_date === '') { result.undatedMilestones++; continue; }
      const due = calendarDayIndex(milestone.due_date);
      if (due === null) result.invalidDates++;
      else if (due < day) result.overdueMilestones++;
      else if (due <= day + 7) result.upcomingMilestones++;
    }
  }
  return result;
}
