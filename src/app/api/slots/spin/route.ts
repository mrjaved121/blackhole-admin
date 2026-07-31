import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { assertNotInMaintenance } from "@/lib/maintenanceMode";
import { getSlotsRepository, getSlotsSettingsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Plays one slot spin server-side (src/lib/games/slots.ts decides the
 * grid/payout/near-miss/jackpot) and returns the result plus the player's
 * new balance/jackpot/free-spins state. The mobile app only renders
 * whatever this returns — same contract as the crash/crossing endpoints.
 */
export async function POST(request: Request) {
  try {
    await assertNotInMaintenance();
  } catch (error) {
    return corsError(error);
  }

  const body = await request.json().catch(() => null);

  const guestId = typeof body?.guestId === "string" ? body.guestId : "";
  const bet = Number(body?.bet);

  if (!guestId) return corsError(new Error("guestId is required"));
  if (!Number.isFinite(bet) || bet <= 0) return corsError(new Error("bet must be a positive number"));

  try {
    const accessToken = extractBearerToken(request);
    const settings = await getSlotsSettingsRepository().get();
    const result = await getSlotsRepository().play({ guestId, accessToken, bet, settings });
    return corsJson(result);
  } catch (error) {
    return corsError(error, 400);
  }
}
