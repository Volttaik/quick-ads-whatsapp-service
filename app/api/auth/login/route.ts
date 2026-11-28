import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { ApiError, assertSameOrigin, clientKey, errorResponse, json, parseBody, rateLimit } from '@/lib/api';
import {
  createSession,
  findUserByEmail,
  normalizeEmail,
  purgeExpiredSessions,
  toProfile,
  verifyPassword,
} from '@/lib/auth/session';
import { homeForRole } from '@/lib/auth/admin';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimit(clientKey(request, 'login'), 10, 15 * 60 * 1000);
    const input = await parseBody(request, schema);
    const user = await findUserByEmail(normalizeEmail(input.email));
    if (!user || !(await verifyPassword(input.password, user.password_hash))) {
      throw new ApiError(401, 'Email or password is incorrect.');
    }
    if (user.suspended_at) {
      throw new ApiError(403, 'This account has been suspended. Contact the Quick Ads administrator.');
    }
    await purgeExpiredSessions();
    await createSession(user.id);
    const profile = toProfile(user);
    // The role decides the interface. The browser never chooses it.
    return json({ user: profile, redirect: homeForRole(profile) });
  } catch (error) {
    return errorResponse(error);
  }
}
