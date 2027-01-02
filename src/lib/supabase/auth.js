import { recoveryOwner } from '@/lib/auth/recoverySession.mjs';
import { getUsableSession, requireSupabase, passwordRecoveryClient, discardPasswordRecovery } from '@/lib/supabaseClient';
import { hasAuthenticatedSignIn, hasRegistrationReceipt } from '@/lib/auth/sessionContract';
import { isRecoveryDestination } from '@/lib/auth/sessionVerification.mjs';
import { withAuthRequestDeadline } from '@/lib/auth/authRequestDeadline.mjs';
import { createAppError, AppErrorCode, mapSupabaseError } from './errors';

const ok = (data) => ({ ok: true, data });
const fail = (error) => ({ ok: false, error });
const serviceException = (error) => error?.code === 'SUPABASE_CONFIGURATION_ERROR'
  ? createAppError(AppErrorCode.CONFIGURATION, error)
  : mapSupabaseError(error);

export async function getSession() {
  try {
    // Confirm the stored token once before protected routes trust its user. The
    // auth pages render independently, so this check no longer delays login UI.
    return ok(await getUsableSession({ required: false, validate: true }));
  } catch (error) {
    return fail(mapSupabaseError(error));
  }
}

export async function signIn(email, password) {
  try {
    const client = requireSupabase();
    const { data, error } = await withAuthRequestDeadline(() => client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    }));
    if (error) return fail(mapSupabaseError(error));
    if (!hasAuthenticatedSignIn(data)) return fail(createAppError(AppErrorCode.SERVICE_UNAVAILABLE));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function signUp(email, password, options = {}) {
  try {
    const client = requireSupabase();
    const { emailRedirectTo, ...userData } = options;
    const { data, error } = await withAuthRequestDeadline(() => client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: userData,
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    }));
    if (error) return fail(mapSupabaseError(error));
    if (!hasRegistrationReceipt(data)) return fail(createAppError(AppErrorCode.SERVICE_UNAVAILABLE));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

/** Sends the sign-up confirmation again; the answer never says whether the address exists. */
export async function resendConfirmation(email, redirectTo) {
  try {
    const client = requireSupabase();
    const { data, error } = await withAuthRequestDeadline(() => client.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
    }));
    if (error) return fail(mapSupabaseError(error));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function signInWithOAuth(provider, redirectTo) {
  try {
    const client = requireSupabase();
    const { data, error } = await withAuthRequestDeadline(() => client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    }));
    if (error) return fail(mapSupabaseError(error));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function signInWithMagicLink(email, redirectTo) {
  try {
    const client = requireSupabase();
    const { data, error } = await withAuthRequestDeadline(() => client.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: redirectTo,
        // Magic-link login is not registration; reject automatic account creation.
        shouldCreateUser: false,
      },
    }));
    if (error) return fail(mapSupabaseError(error));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

/** Ends this device's session only, unless every device is asked for. */
export async function signOut({ everywhere = false } = {}) {
  try {
    const client = requireSupabase();
    const { error } = await withAuthRequestDeadline(() => client.auth.signOut({ scope: everywhere ? 'global' : 'local' }));
    if (error) return fail(mapSupabaseError(error));
    return ok(null);
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function refreshSession() {
  try {
    return ok(await getUsableSession({
      forceRefresh: true,
      required: false,
      validate: true,
    }));
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function resetPassword(email, redirectTo) {
  try {
    if (!isRecoveryDestination(redirectTo, window.location.origin, import.meta.env.BASE_URL)) {
      return fail(createAppError(AppErrorCode.EXPIRED_RECOVERY_LINK));
    }
    const client = requireSupabase();
    const { data, error } = await withAuthRequestDeadline(() => client.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo },
    ));
    if (error) return fail(mapSupabaseError(error));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}

export async function updatePassword(password) {
  try {
    const client = passwordRecoveryClient;
    const owner = await withAuthRequestDeadline(() => recoveryOwner(client));
    if (!owner || client !== passwordRecoveryClient) return fail(createAppError(AppErrorCode.EXPIRED_RECOVERY_LINK));
    const { data, error } = await withAuthRequestDeadline(() => client.auth.updateUser({ password }));
    if (error) return fail(mapSupabaseError(error));
    discardPasswordRecovery();
    if (data?.user?.id !== owner) return fail(createAppError(AppErrorCode.SERVICE_UNAVAILABLE));
    return ok(data);
  } catch (error) {
    return fail(serviceException(error));
  }
}
