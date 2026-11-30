import { type NextRequest } from 'next/server';
import { assertSameOrigin, errorResponse, json } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { disconnectWorkerAccount, refreshPairingCode } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

/** Requests a new pairing code after the previous one expired. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await requireWorker();
    if (user.role !== 'worker') {
      return json({ error: 'Only a service worker can link a WhatsApp account.' }, 403);
    }
    const { id } = await context.params;
    return json({ account: await refreshPairingCode(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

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
