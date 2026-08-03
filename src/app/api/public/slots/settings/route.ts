import { corsError, corsJson, corsPreflight } from "@/lib/http/publicApiCors";
import { getSlotsSettingsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Public, read-only Slot Machine settings — same convention as
 * /api/public/crash/settings. Lets the mobile app's bet stepper track
 * whatever min/max bet admin has live right now instead of the hardcoded
 * AppConstants.minBet/maxBet fallback.
 */
export async function GET() {
  try {
    const settings = await getSlotsSettingsRepository().get();
    return corsJson({ minBet: settings.minBet, maxBet: settings.maxBet, rtp: settings.rtp });
  } catch (error) {
    return corsError(error, 500);
  }
}
