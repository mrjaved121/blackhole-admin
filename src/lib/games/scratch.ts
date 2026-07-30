import { weightedPickIndex } from "@/lib/games/weightedPick";

/** Admin-adjustable RTP tiers — same discrete-dropdown convention as crash's RTP_OPTIONS. */
export const SCRATCH_RTP_OPTIONS = [88, 90, 92, 94, 96] as const;
export const DEFAULT_SCRATCH_RTP: number = 92;
export const SCRATCH_MIN_BET_RANGE = { min: 5, max: 50 } as const;
export const SCRATCH_MAX_BET_RANGE = { min: 100, max: 5000 } as const;
export const DEFAULT_SCRATCH_MIN_BET = 10;
export const DEFAULT_SCRATCH_MAX_BET = 500;

export interface ScratchTier {
  multiplier: number;
  symbol: string;
  label: string;
}

/**
 * Multipliers/symbols/labels are fixed — mirrored for rendering by the
 * mobile app's scratch_screen.dart. Weights below are this table's
 * ORIGINAL/reference shape at exactly 92.4% RTP (sum(weight * multiplier)
 * / sum(weight) = 924/1000); admin RTP tuning (see weightsForRtp) only
 * ever adjusts the "No win" tier's weight to hit a different target, same
 * technique as wheel.ts. Retune the winning rows here only if the
 * paytable itself changes.
 */
export const SCRATCH_TIERS: Array<ScratchTier & { weight: number }> = [
  { multiplier: 0, weight: 648, symbol: "💀", label: "No win" },
  { multiplier: 2, weight: 232, symbol: "🍋", label: "2x" },
  { multiplier: 3, weight: 90, symbol: "🍒", label: "3x" },
  { multiplier: 5, weight: 25, symbol: "🔔", label: "5x" },
  { multiplier: 10, weight: 4, symbol: "💎", label: "10x" },
  { multiplier: 25, weight: 1, symbol: "👑", label: "25x jackpot" },
];

const WINNING_TIERS = SCRATCH_TIERS.slice(1);
const WINNING_WEIGHTED_SUM = WINNING_TIERS.reduce((sum, t) => sum + t.weight * t.multiplier, 0);
const WINNING_WEIGHT_SUM = WINNING_TIERS.reduce((sum, t) => sum + t.weight, 0);

/** Solves the "No win" weight that makes the table's overall RTP equal `rtpPercent`, keeping every winning tier's weight fixed. */
function noWinWeightForRtp(rtpPercent: number): number {
  const targetRtp = rtpPercent / 100;
  const noWinWeight = WINNING_WEIGHTED_SUM / targetRtp - WINNING_WEIGHT_SUM;
  return Math.max(1, Math.round(noWinWeight));
}

function weightsForRtp(rtpPercent: number): number[] {
  return [noWinWeightForRtp(rtpPercent), ...WINNING_TIERS.map((t) => t.weight)];
}

export interface ScratchResult {
  tierIndex: number;
  multiplier: number;
  winAmount: number;
  /** 3 panel symbols to reveal — all matching on a win, guaranteed non-matching on a loss. Purely cosmetic; the prize is already decided above. */
  panels: string[];
}

export function playScratch(cost: number, rtp: number = DEFAULT_SCRATCH_RTP): ScratchResult {
  const tierIndex = weightedPickIndex(weightsForRtp(rtp));
  const tier = SCRATCH_TIERS[tierIndex];
  const winAmount = Math.floor(cost * tier.multiplier);
  const panels = winAmount > 0 ? [tier.symbol, tier.symbol, tier.symbol] : threeDistinctSymbols();
  return { tierIndex, multiplier: tier.multiplier, winAmount, panels };
}

export function validateScratchSettingsPatch(patch: { rtp?: number; minBet?: number; maxBet?: number }): void {
  if (patch.rtp !== undefined && !(SCRATCH_RTP_OPTIONS as readonly number[]).includes(patch.rtp)) {
    throw new Error(`rtp must be one of ${SCRATCH_RTP_OPTIONS.join(", ")}`);
  }
  if (
    patch.minBet !== undefined &&
    (!Number.isInteger(patch.minBet) ||
      patch.minBet < SCRATCH_MIN_BET_RANGE.min ||
      patch.minBet > SCRATCH_MIN_BET_RANGE.max)
  ) {
    throw new Error(
      `minBet must be a whole number between ${SCRATCH_MIN_BET_RANGE.min} and ${SCRATCH_MIN_BET_RANGE.max}`,
    );
  }
  if (
    patch.maxBet !== undefined &&
    (!Number.isInteger(patch.maxBet) ||
      patch.maxBet < SCRATCH_MAX_BET_RANGE.min ||
      patch.maxBet > SCRATCH_MAX_BET_RANGE.max)
  ) {
    throw new Error(
      `maxBet must be a whole number between ${SCRATCH_MAX_BET_RANGE.min} and ${SCRATCH_MAX_BET_RANGE.max}`,
    );
  }
}

/** 3 distinct symbols from the tier set — guarantees no accidental 3-of-a-kind on a loss. */
function threeDistinctSymbols(): string[] {
  const pool = SCRATCH_TIERS.map((t) => t.symbol);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}
