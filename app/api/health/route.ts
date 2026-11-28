import { one } from '@/lib/db/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Railway health check: the app and its database must both answer. */
export async function GET() {
  try {
    const row = await one<{ total: number }>('SELECT COUNT(*) AS total FROM users');
    return Response.json({ ok: true, users: Number(row?.total) || 0, at: new Date().toISOString() });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : 'Database unavailable.' },
      { status: 503 },
    );
  }
}
