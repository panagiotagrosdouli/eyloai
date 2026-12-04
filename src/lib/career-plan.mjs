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

export function verifiedCareerGoal(row, owner, title) {
  if (!owner || !row?.id || row.user_id !== owner || row.area !== 'work' || (title !== undefined && row.title !== title)) throw new Error('Career goal receipt could not be verified. Reload before retrying.');
  return row;
}
