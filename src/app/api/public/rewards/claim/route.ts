import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { assertNotInMaintenance } from "@/lib/maintenanceMode";
import { getRewardsRepository } from "@/lib/repositories";
import type { RewardClaimType } from "@/lib/types";

const VALID_TYPES: RewardClaimType[] = ["mission", "achievement", "daily_bonus"];

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Replaces the old /api/slots/bonus free-form {amount, reason} call for
 * missions/achievements/daily-bonus — see supabase/schema.sql's
 * mission_definitions doc comment for why. The caller says *which*
 * catalog entry it thinks it's claiming; the server independently
 * verifies eligibility and decides the payout, ignoring anything the
 * client believes about its own progress. /api/slots/bonus itself is
 * unchanged and still exists for other uses of manual balance grants.
 */
export async function POST(request: Request) {
  try {
    await assertNotInMaintenance();
  } catch (error) {
    return corsError(error);
  }

  const body = await request.json().catch(() => null);
  const guestId = typeof body?.guestId === "string" ? body.guestId : "";
  const catalogType = VALID_TYPES.includes(body?.catalogType) ? (body.catalogType as RewardClaimType) : undefined;
  const catalogId = typeof body?.catalogId === "string" ? body.catalogId : "";

  if (!guestId) return corsError(new Error("guestId is required"));
  if (!catalogType) return corsError(new Error("catalogType must be one of mission, achievement, daily_bonus"));
  if (!catalogId) return corsError(new Error("catalogId is required"));

  try {
    const accessToken = extractBearerToken(request);
    const result = await getRewardsRepository().claim({ guestId, accessToken, catalogType, catalogId });
    return corsJson(result);
  } catch (error) {
    return corsError(error);
  }
}
