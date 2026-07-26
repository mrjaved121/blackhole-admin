import { corsError, corsJson, corsPreflight } from "@/lib/http/publicApiCors";
import { getCrashRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Public "who's playing right now" snapshot (recent active/won/lost bets
 * across all players) — same caller-agnostic shape as ./leaderboard.
 * Backs the mobile app's Live Members/Live Stats/Live Leaderboard widgets;
 * real-time pushes after this initial snapshot come from Supabase Realtime
 * on the `crash_bets` table directly, not from this endpoint.
 */
export async function GET() {
  try {
    const bets = await getCrashRepository().getLiveBets();
    return corsJson({ bets });
  } catch (error) {
    return corsError(error, 500);
  }
}
