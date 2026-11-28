import { type NextRequest } from 'next/server';
import { errorResponse, json, timingSafeEqualText } from '@/lib/api';
import { runSchedulerTick } from '@/lib/delivery-scheduler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Manual/recovery entry point for the campaign scheduler. The server already
 * runs it every minute; this route lets an operator or external cron trigger
 * the same idempotent tick with CRON_SECRET.
 */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return json({ error: 'CRON_SECRET is not configured.' }, 503);
  const authorization = request.headers.get('authorization') || '';
  const provided = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!timingSafeEqualText(provided, secret)) {
    return json({ error: 'Unauthorized scheduler request.' }, 401);
  }
  return json(await runSchedulerTick());
}

export async function GET(request: NextRequest) {
  try {
    return await handle(request);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    return await handle(request);
  } catch (error) {
    return errorResponse(error);
  }
}
