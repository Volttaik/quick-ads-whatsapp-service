import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { ApiError, assertSameOrigin, clientKey, errorResponse, json, parseBody, rateLimit } from '@/lib/api';
import { createSession, findUserByEmail, hashPassword, normalizeEmail, toProfile } from '@/lib/auth/session';
import { isoNow, newId, run } from '@/lib/db/client';
import { ensureReferralCode } from '@/lib/db/affiliates';
import { rememberContact } from '@/lib/db/contacts';
import { normalizePhone } from '@/lib/phone';

export const runtime = 'nodejs';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().trim().min(8, 'Enter your WhatsApp number').max(30),
  password: z.string().min(8, 'Use at least 8 characters').max(128),
});

/** Workers create their own account; it is separate from a customer account. */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimit(clientKey(request, 'worker-register'), 5, 15 * 60 * 1000);
    const input = await parseBody(request, schema);
    const email = normalizeEmail(input.email);
    const phone = normalizePhone(input.phone);
    if (!phone) throw new ApiError(422, 'Enter a valid Nigerian WhatsApp number.');
    if (await findUserByEmail(email)) throw new ApiError(409, 'An account with that email already exists.');

    const id = newId();
    const now = isoNow();
    await run(
      `INSERT INTO users (id, email, password_hash, name, role, whatsapp, phone, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'worker', ?, ?, ?, ?)`,
      [id, email, await hashPassword(input.password), input.name.trim(), phone, phone, now, now],
    );
    await ensureReferralCode(id);
    await rememberContact({ phone, name: input.name, source: 'worker', userId: id });
    await createSession(id);

    const user = await findUserByEmail(email);
    return json({ user: user ? toProfile(user) : null, redirect: '/worker' }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
