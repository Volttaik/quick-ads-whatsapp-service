import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { ApiError, assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { listWorkerWithdrawals, requestWithdrawal } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  /** Amount in naira; converted to kobo server-side. */
  amount: z.coerce.number().positive('Enter the amount you want to withdraw.'),
  destination: z.string().trim().min(5, 'Enter the account that should receive the payment.').max(200),
  method: z.enum(['bank_transfer', 'opay', 'palmpay', 'other']).optional(),
});

export async function GET() {
  try {
    const user = await requireWorker();
    if (user.role !== 'worker') return json({ withdrawals: [] });
    return json({ withdrawals: await listWorkerWithdrawals(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireWorker();
    if (user.role !== 'worker') throw new ApiError(403, 'Only a service worker can request a withdrawal.');
    const input = await parseBody(request, schema);
    const result = await requestWithdrawal(user.id, {
      amountKobo: Math.round(input.amount * 100),
      destination: input.destination,
      method: input.method,
    });
    return json(result, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
