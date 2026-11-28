import { type NextRequest } from 'next/server';
import { ApiError, assertSameOrigin, errorResponse, json, parseBody } from '@/lib/api';
import { getSessionUser } from '@/lib/auth/session';
import { createAdvertisement, listAds } from '@/lib/db/ads';
import { adInputSchema } from '@/lib/validation/ads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Only the signed-in advertiser's own campaigns are returned. There is no
 * public catalogue: an advertisement belongs to the customer who paid for it.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new ApiError(401, 'Sign in to view advertisements.');
    return json({ ads: await listAds(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await getSessionUser();
    if (!user) throw new ApiError(401, 'Sign in to create an advertisement.');
    const input = await parseBody(request, adInputSchema);
    if (!input.contactPhone) throw new ApiError(422, 'Enter the phone number interested customers should use.');
    // Drafts stay allowed; launching needs a number the preview can reach.


    const ad = await createAdvertisement(user.id, {
      ...input,
      businessName: input.businessName || user.business || user.name,
    });
    return json({ ad }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
