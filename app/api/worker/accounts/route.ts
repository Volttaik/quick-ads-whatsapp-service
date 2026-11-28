import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { createWorkerAccount, listWorkerAccounts } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ label: z.string().trim().max(80).optional() });

export async function GET() {
  try {
    const user = await requireWorker();
    if (user.role !== 'worker') return json({ accounts: [] });
    return json({ accounts: await listWorkerAccounts(user.id, false) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Creates a pairing session. The Baileys runtime attaches the QR a moment later. */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireWorker();
    if (user.role !== 'worker') {
      return json({ error: 'Only a service worker can connect a WhatsApp account.' }, 403);
    }
    const input = await parseBody(request, schema);
    const account = await createWorkerAccount(user.id, input.label || '');
    return json({ account }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
