import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { updateWorker } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(200).optional(),
  password: z.string().min(8).max(200).optional(),
  suspended: z.boolean().optional(),
});

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const { id } = await context.params;
    const input = await parseBody(request, schema);
    return json(await updateWorker(id, input));
  } catch (error) {
    return errorResponse(error);
  }
}
