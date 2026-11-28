import { type NextRequest } from 'next/server';
import { assertSameOrigin, errorResponse, json } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { disconnectWorkerAccount } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireWorker();
    const { id } = await context.params;
    return json(await disconnectWorkerAccount(user.id, id));
  } catch (error) {
    return errorResponse(error);
  }
}
