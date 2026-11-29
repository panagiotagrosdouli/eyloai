export function normalizeCareerGoalTitle(value) {
  const title = String(value || '').replace(/\s+/g, ' ').trim();
  if (title.length < 5) throw new Error('Write a career goal with at least 5 characters.');
  if (title.length > 160) throw new Error('Career goals must be 160 characters or fewer.');
  return title;
}

export function createCareerGoalRecord(title) {
  return {
    title: normalizeCareerGoalTitle(title),
    area: 'work',
    status: 'active',
    description: 'Career or portfolio goal. Add dated milestones to track progress.',
    milestones: [],
  };
}
