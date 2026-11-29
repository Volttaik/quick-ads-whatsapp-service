import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/admin';
import { getPlatformSettings, updatePlatformSettings } from '@/lib/db/platform-settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  dailyMessageMode: z.union([z.literal(1), z.literal(2)]).optional(),
  /** Reward and minimum withdrawal are entered in naira. */
  rewardPerMessage: z.coerce.number().min(0).max(100_000).optional(),
  minimumWithdrawal: z.coerce.number().min(0).max(10_000_000).optional(),
  messagingPaused: z.boolean().optional(),
  batchSize: z.coerce.number().int().min(1).max(200).optional(),
  /** Percentage of a referred customer's ad spend paid to the worker. */
  affiliateRate: z.coerce.number().min(0).max(100).optional(),
  dispatchGroups: z.coerce.number().int().min(1).max(5).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    return json({ settings: await getPlatformSettings() });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Controls the daily allocation, reward, withdrawal floor and global pause. */
export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const input = await parseBody(request, schema);
    const settings = await updatePlatformSettings({
      ...(input.dailyMessageMode !== undefined
        ? { dailyMessageMode: input.dailyMessageMode }
        : {}),
      ...(input.rewardPerMessage !== undefined
        ? { rewardPerMessageKobo: Math.round(input.rewardPerMessage * 100) }
        : {}),
      ...(input.minimumWithdrawal !== undefined
        ? { minimumWithdrawalKobo: Math.round(input.minimumWithdrawal * 100) }
        : {}),
      ...(input.messagingPaused !== undefined ? { messagingPaused: input.messagingPaused } : {}),
      ...(input.batchSize !== undefined ? { batchSize: input.batchSize } : {}),
      ...(input.affiliateRate !== undefined
        ? { affiliateRateBps: Math.round(input.affiliateRate * 100) }
        : {}),
      ...(input.dispatchGroups !== undefined ? { dispatchGroups: input.dispatchGroups } : {}),
    });
    return json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}
