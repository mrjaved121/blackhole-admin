import { weightedPickIndex } from "@/lib/games/weightedPick";

/** Admin-adjustable RTP tiers — same discrete-dropdown convention as crash's RTP_OPTIONS. */
export const WHEEL_RTP_OPTIONS = [88, 90, 92, 94, 96] as const;
export const DEFAULT_WHEEL_RTP: number = 92;
export const WHEEL_MIN_BET_RANGE = { min: 5, max: 50 } as const;
export const WHEEL_MAX_BET_RANGE = { min: 100, max: 5000 } as const;
export const DEFAULT_WHEEL_MIN_BET = 10;
export const DEFAULT_WHEEL_MAX_BET = 500;

export interface WheelSegment {
  multiplier: number;
  label: string;
}

/**
 * 8 segments. Multipliers/labels are fixed — they're what's painted on the
 * wheel face in blackhole_app's wheel_screen.dart, so changing a payout
 * without changing its label would look broken. Weights below are this
 * table's ORIGINAL/reference shape at exactly 92% RTP (sum(weight *
 * multiplier) / sum(weight) = 184/200); admin RTP tuning (see
 * weightsForRtp) only ever adjusts the Bust segment's weight to hit a
 * different target, the same technique real slot machines use to change
 * RTP without touching the paytable a player actually sees. Retune the
 * non-Bust rows here only if the paytable itself changes — the mobile
 * app's copy must stay in sync either way.
 */
export const WHEEL_SEGMENTS: Array<WheelSegment & { weight: number }> = [
  { multiplier: 0, weight: 56, label: "Bust" },
  { multiplier: 0.5, weight: 48, label: "0.5x" },
  { multiplier: 1, weight: 44, label: "1x" },
  { multiplier: 1.5, weight: 26, label: "1.5x" },
  { multiplier: 2, weight: 14, label: "2x" },
  { multiplier: 3, weight: 8, label: "3x" },
  { multiplier: 5, weight: 3, label: "5x" },
  { multiplier: 10, weight: 1, label: "10x" },
];

const NON_BUST_SEGMENTS = WHEEL_SEGMENTS.slice(1);
const NON_BUST_WEIGHTED_SUM = NON_BUST_SEGMENTS.reduce((sum, s) => sum + s.weight * s.multiplier, 0);
const NON_BUST_WEIGHT_SUM = NON_BUST_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);

/** Solves the Bust weight that makes the table's overall RTP equal `rtpPercent`, keeping every other segment's weight fixed. */
function bustWeightForRtp(rtpPercent: number): number {
  const targetRtp = rtpPercent / 100;
  const bustWeight = NON_BUST_WEIGHTED_SUM / targetRtp - NON_BUST_WEIGHT_SUM;
  return Math.max(1, Math.round(bustWeight));
}

function weightsForRtp(rtpPercent: number): number[] {
  return [bustWeightForRtp(rtpPercent), ...NON_BUST_SEGMENTS.map((s) => s.weight)];
}

export interface WheelResult {
  segmentIndex: number;
  multiplier: number;
  winAmount: number;
}

export function spinWheel(bet: number, rtp: number = DEFAULT_WHEEL_RTP): WheelResult {
  const segmentIndex = weightedPickIndex(weightsForRtp(rtp));
  const multiplier = WHEEL_SEGMENTS[segmentIndex].multiplier;
  return { segmentIndex, multiplier, winAmount: Math.floor(bet * multiplier) };
}

export function validateWheelSettingsPatch(patch: { rtp?: number; minBet?: number; maxBet?: number }): void {
  if (patch.rtp !== undefined && !(WHEEL_RTP_OPTIONS as readonly number[]).includes(patch.rtp)) {
    throw new Error(`rtp must be one of ${WHEEL_RTP_OPTIONS.join(", ")}`);
  }
  if (
    patch.minBet !== undefined &&
    (!Number.isInteger(patch.minBet) || patch.minBet < WHEEL_MIN_BET_RANGE.min || patch.minBet > WHEEL_MIN_BET_RANGE.max)
  ) {
    throw new Error(`minBet must be a whole number between ${WHEEL_MIN_BET_RANGE.min} and ${WHEEL_MIN_BET_RANGE.max}`);
  }
  if (
    patch.maxBet !== undefined &&
    (!Number.isInteger(patch.maxBet) || patch.maxBet < WHEEL_MAX_BET_RANGE.min || patch.maxBet > WHEEL_MAX_BET_RANGE.max)
  ) {
    throw new Error(`maxBet must be a whole number between ${WHEEL_MAX_BET_RANGE.min} and ${WHEEL_MAX_BET_RANGE.max}`);
  }
}
