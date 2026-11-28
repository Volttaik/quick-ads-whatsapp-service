import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { decideWithdrawal } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.object({
  action: z.enum(['approve', 'reject', 'paid']),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const admin = await requireAdmin();
    const { id } = await context.params;
    const input = await parseBody(request, schema);
    return json(await decideWithdrawal(admin.id, id, input.action, input.note || ''));
  } catch (error) {
    return errorResponse(error);
  }
}
