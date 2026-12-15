const changed = () => Object.assign(new Error('The onboarding account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
const receiptError = () => Object.assign(new Error('The onboarding profile save could not be verified.'), { code: 'ONBOARDING_PROFILE_UNCONFIRMED' });

/** Save optional goal first, then confirm the account-scoped profile. */
export async function completeOnboarding({ ownerId, userType, completedAt, saveGoal, saveProfile, isCurrent, onGoalConfirmed }) {
  if (typeof ownerId !== 'string' || !ownerId || typeof userType !== 'string' || !userType ||
      typeof completedAt !== 'string' || !Number.isFinite(Date.parse(completedAt))) throw new Error('Invalid onboarding request.');
  const check = () => { if (!isCurrent()) throw changed(); };
  check();
  if (saveGoal) {
    await saveGoal();
    check();
    onGoalConfirmed?.();
  }
  check();
  const profile = await saveProfile({ expectedUserId: ownerId, syncAuthMetadata: false });
  check();
  if (profile?.id !== ownerId || profile.user_type !== userType || profile.onboarding_completed_at !== completedAt) throw receiptError();
  return profile;
}

export function onboardingFailureMessage(error, goalConfirmed = false) {
  if (['ENTITY_OWNER_CHANGED','SESSION_CHANGED','ENTITY_OWNER_MISMATCH','AUTH_REQUIRED'].includes(error?.code)) {
    return 'Your account or session changed. Sign in again before continuing.';
  }
  return goalConfirmed
    ? 'Your first goal was saved, but your profile setup was not confirmed. Retry to finish your profile; the same goal will not be created again.'
    : 'Your setup could not be confirmed. Your answers are still here; retry or skip. If you requested a goal, check Life Goals before changing it.';
}
