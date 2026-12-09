import { loadExactLifeTask } from './life-task-target.mjs';

export const STUDY_TARGET_ERROR = 'The requested private study item could not be loaded. Check access and retry.';

export function isStudyPlannerItem(item) {
  return Boolean(item && item.area === 'study' && ['study', 'syllabus', 'exam', 'task'].includes(item.kind || 'task'));
}

// A link must resolve to the exact owned study record, not another Life item.
export async function loadExactStudyItem({ repository, id, ownerId }) {
  try {
    const item = await loadExactLifeTask({ repository, id, ownerId });
    if (!isStudyPlannerItem(item)) throw new Error(STUDY_TARGET_ERROR);
    return item;
  } catch {
    throw new Error(STUDY_TARGET_ERROR);
  }
}
