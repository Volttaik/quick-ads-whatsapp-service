import 'server-only';

import { ApiError } from '@/lib/api';
import { getSessionUser } from '@/lib/auth/session';
import type { Profile } from '@/lib/types';

function adminEmails() {
  return new Set(
    (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** ADMIN_EMAILS keeps working, and an account explicitly given the admin role also qualifies. */
export function isAdminEmail(email: string) {
  const allowed = adminEmails();
  return allowed.size > 0 && allowed.has(String(email || '').trim().toLowerCase());
}

export function isAdminProfile(user: Profile | null | undefined) {
  return Boolean(user && (user.role === 'admin' || isAdminEmail(user.email)));
}

/** The administration interface is restricted to platform administrators. */
export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, 'Sign in to continue.');
  if (!isAdminProfile(user)) throw new ApiError(403, 'This area is restricted to the platform owner.');
  return user;
}

/**
 * The WhatsApp service interface is restricted to service workers. An
 * administrator may inspect it, but a customer account can never reach it.
 */
export async function requireWorker() {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, 'Sign in to continue.');
  if (user.role !== 'worker' && user.role !== 'admin') {
    throw new ApiError(403, 'This area is restricted to WhatsApp service workers.');
  }
  return user;
}

/** The interface a signed-in account belongs to. */
export function homeForRole(user: Profile) {
  if (isAdminProfile(user)) return '/admin';
  if (user.role === 'worker') return '/worker';
  return '/app';
}
