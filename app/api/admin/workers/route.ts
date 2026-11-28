import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { createWorker, listWorkers } from '@/lib/db/workers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter the worker’s name.').max(80),
  email: z.string().trim().email('Enter a valid service email.').max(200),
  password: z.string().min(8, 'The service password must be at least 8 characters.').max(200),
});

export async function GET() {
  try {
    await requireAdmin();
    return json({ workers: await listWorkers() });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Service workers cannot register themselves: an administrator creates them. */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const input = await parseBody(request, schema);
    return json({ worker: await createWorker(input) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
