import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { getSlotsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Credits a reward (mission/achievement/daily-bonus claim) to slot_balance.
 * See SlotsRepository.grantBonus's doc comment for why this exists as its
 * own endpoint rather than the client just bumping its local balance.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  const guestId = typeof body?.guestId === "string" ? body.guestId : "";
  const amount = Number(body?.amount);
  const reason = typeof body?.reason === "string" ? body.reason : "bonus";

  if (!guestId) return corsError(new Error("guestId is required"));
  if (!Number.isFinite(amount) || amount <= 0) return corsError(new Error("amount must be a positive number"));

  try {
    const accessToken = extractBearerToken(request);
    const result = await getSlotsRepository().grantBonus({ guestId, accessToken, amount, reason });
    return corsJson(result);
  } catch (error) {
    return corsError(error, 400);
  }
}
