import { playScratch } from "@/lib/games/scratch";
import { spinWheel } from "@/lib/games/wheel";
import type { GameRoundType } from "@/lib/types";

/**
 * Shared by both mock and Supabase GameRoundRepository.play — settings are
 * fetched by the caller (src/app/api/games/[id]/play/route.ts, via
 * getWheelSettingsRepository/getScratchSettingsRepository) and passed in
 * here rather than fetched by this function itself, so this file never
 * needs to import the repository-selector index (which would create a
 * mock/supabase repository <-> repositories/index.ts import cycle).
 */
export function resolveGameRoundOutcome(
  gameType: GameRoundType,
  bet: number,
  settings: { rtp: number; minBet: number; maxBet: number },
): { result: unknown; winAmount: number } {
  if (!Number.isFinite(bet) || bet < settings.minBet || bet > settings.maxBet) {
    throw new Error(`Bet must be between ${settings.minBet} and ${settings.maxBet} credits`);
  }
  if (gameType === "wheel") {
    const result = spinWheel(bet, settings.rtp);
    return { result, winAmount: result.winAmount };
  }
  const result = playScratch(bet, settings.rtp);
  return { result, winAmount: result.winAmount };
}
