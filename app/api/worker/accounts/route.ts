import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireWorker } from '@/lib/auth/admin';
import { createWorkerAccount, listWorkerAccounts } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  /**
   * Only needed for a pairing code. A QR code is scanned by the phone that is
   * being linked, so the number is learned when the device connects.
   */
  phone: z.string().trim().max(25).optional(),
  /** QR scanning, or an eight-character code typed on the phone. */
  method: z.enum(['qr', 'pairing']).optional(),
  label: z.string().trim().max(80).optional(),
});

export async function GET() {
  try {
    const user = await requireWorker();
    if (user.role !== 'worker') return json({ accounts: [] });
    return json({ accounts: await listWorkerAccounts(user.id, false) });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Starts a WhatsApp link for the worker's phone number. The Baileys runtime
 * attaches the QR code or pairing code a moment later, and the worker
 * dashboard polls until the account reports `connected`.
 */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireWorker();
    if (user.role !== 'worker') {
      return json({ error: 'Only a service worker can connect a WhatsApp account.' }, 403);
    }
    const input = await parseBody(request, schema);
    const account = await createWorkerAccount(user.id, {
      phone: input.phone,
      method: input.method || 'qr',
      label: input.label,
    });
    return json({ account }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
