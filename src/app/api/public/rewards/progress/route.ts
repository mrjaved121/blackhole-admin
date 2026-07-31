import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { getRewardsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * This player's server-computed progress against every active mission/
 * achievement/the daily bonus — see src/lib/rewards/progress.ts. Always
 * recomputed from round-history tables, never cached/stored, so it's
 * never stale relative to what the player actually did.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const guestId = searchParams.get("guestId");
  if (!guestId) return corsError(new Error("guestId is required"));

  try {
    const accessToken = extractBearerToken(request);
    const progress = await getRewardsRepository().getProgress({ guestId, accessToken });
    return corsJson(progress);
  } catch (error) {
    return corsError(error);
  }
}
