import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { getSlotsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/** Fetches (creating on first sight) the current slot balance/jackpot/free-spins — mirrors games/crash/balance. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const guestId = searchParams.get("guestId");
  if (!guestId) return corsError(new Error("guestId is required"));

  try {
    const accessToken = extractBearerToken(request);
    const result = await getSlotsRepository().getOrCreatePlayerState({ guestId, accessToken });
    return corsJson(result);
  } catch (error) {
    return corsError(error, 500);
  }
}
