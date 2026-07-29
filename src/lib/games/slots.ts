import { randomInt } from "crypto";

// Slot machine core math — server-authoritative port of blackhole_app's
// SpinEngine/GameConstants (lib/features/slot/domain/services/spin_engine.dart,
// lib/core/constants/game_constants.dart). Pure functions only — no I/O —
// mirroring src/lib/games/wheel.ts and scratch.ts's split. Values below must
// stay numerically identical to the Dart originals; the mobile app no longer
// has its own copy of this logic, only the rendering.

export const REEL_COUNT = 3;
export const SYMBOLS_PER_REEL = 3;

/** Row-index paylines across the 3x3 grid — same 5 lines as GameConstants.paylines. */
export const PAYLINES: number[][] = [
  [0, 0, 0], // top row
  [1, 1, 1], // middle row
  [2, 2, 2], // bottom row
  [0, 1, 2], // diagonal \
  [2, 1, 0], // diagonal /
];

export const SLOT_SYMBOLS = [
  "skull",
  "lemon",
  "cherry",
  "bell",
  "bar",
  "coin",
  "diamond",
  "luckyStar",
  "seven",
] as const;

export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];

/** Relative weight for the weighted-random reel draw — higher-paying symbols are intentionally rarer. */
const SYMBOL_WEIGHT: Record<SlotSymbol, number> = {
  skull: 22,
  lemon: 20,
  cherry: 18,
  bell: 14,
  bar: 10,
  coin: 8,
  diamond: 5,
  luckyStar: 2,
  seven: 1,
};

/** Payout as a multiple of the current bet for 3-in-a-row — tuned (with PAYLINES' 5 lines) to land close to TARGET_RTP. */
const SYMBOL_PAYOUT_MULTIPLIER: Record<SlotSymbol, number> = {
  skull: 0,
  lemon: 5,
  cherry: 7,
  bell: 15,
  bar: 25,
  coin: 40,
  diamond: 75,
  luckyStar: 150,
  seven: 500,
};

export const TARGET_RTP = 0.92;
export const NEAR_MISS_CHANCE = 0.12;
export const FREE_SPINS_TRIGGER_COUNT = 3;
export const FREE_SPINS_AWARDED = 5;
export const FREE_SPINS_MULTIPLIER = 2.0;
export const JACKPOT_SEED = 500;
export const JACKPOT_CONTRIBUTION_RATE = 0.01;
export const JACKPOT_WIN_CHANCE = 0.0025;

const WEIGHTED_POOL: SlotSymbol[] = SLOT_SYMBOLS.flatMap((symbol) =>
  Array<SlotSymbol>(SYMBOL_WEIGHT[symbol]).fill(symbol),
);

function randomDouble(): number {
  // 53 bits of randomness via crypto.randomInt, scaled to [0, 1) — same
  // distribution shape as Dart's math.Random().nextDouble() (approximate,
  // not bit-identical, which is fine: no reveal/replay claim is made for
  // slots the way crash/crossing's provably-fair seeds are).
  return randomInt(0, 2 ** 32) / 2 ** 32;
}

function randomSymbol(): SlotSymbol {
  return WEIGHTED_POOL[randomInt(0, WEIGHTED_POOL.length)];
}

function weightedGrid(): SlotSymbol[][] {
  return Array.from({ length: SYMBOLS_PER_REEL }, () =>
    Array.from({ length: REEL_COUNT }, () => randomSymbol()),
  );
}

/** Paylines where all 3 symbols on that line match. */
function winningLines(grid: SlotSymbol[][]): number[][] {
  return PAYLINES.filter((line) => line.every((row, col) => grid[row][col] === grid[line[0]][0]));
}

/**
 * Mutates a copy of `grid` so exactly one payline shows 2 matching symbols
 * plus a 3rd symbol adjacent to them in paytable order — the "so close!"
 * near-miss, mirroring SpinEngine._forceNearMiss exactly.
 */
function forceNearMiss(grid: SlotSymbol[][]): SlotSymbol[][] {
  const copy = grid.map((row) => [...row]);
  const line = PAYLINES[randomInt(0, PAYLINES.length)];

  const matchedIndex = randomInt(0, SLOT_SYMBOLS.length);
  const matched = SLOT_SYMBOLS[matchedIndex];
  const adjacentIndex = matchedIndex === SLOT_SYMBOLS.length - 1 ? matchedIndex - 1 : matchedIndex + 1;
  const adjacent = SLOT_SYMBOLS[adjacentIndex];

  const oddOneOutCol = randomInt(0, REEL_COUNT);
  for (let col = 0; col < REEL_COUNT; col++) {
    copy[line[col]][col] = col === oddOneOutCol ? adjacent : matched;
  }
  return copy;
}

export interface SlotSpinResult {
  grid: SlotSymbol[][];
  winningCells: [number, number][];
  totalPayout: number;
  isJackpot: boolean;
  isNearMiss: boolean;
}

/**
 * Decides one spin server-side: grid, winning paylines, payout (before
 * jackpot pot is added — see the repository layer for pot bookkeeping),
 * and whether it's a near-miss. `payoutMultiplier` is 2.0 during a free
 * spin (FREE_SPINS_MULTIPLIER), 1.0 otherwise — same contract as the old
 * SpinEngine.spin.
 */
export function spinSlots(params: { bet: number; payoutMultiplier?: number }): SlotSpinResult {
  const payoutMultiplier = params.payoutMultiplier ?? 1.0;
  const grid = weightedGrid();
  const lines = winningLines(grid);

  if (lines.length > 0) {
    const winningCells = new Set<string>();
    let payout = 0;
    for (const line of lines) {
      for (let col = 0; col < line.length; col++) winningCells.add(`${line[col]},${col}`);
      payout += Math.round(params.bet * SYMBOL_PAYOUT_MULTIPLIER[grid[line[0]][0]] * payoutMultiplier);
    }
    const isJackpot = randomDouble() < JACKPOT_WIN_CHANCE;
    return {
      grid,
      winningCells: [...winningCells].map((key) => key.split(",").map(Number) as [number, number]),
      totalPayout: payout,
      isJackpot,
      isNearMiss: false,
    };
  }

  if (randomDouble() < NEAR_MISS_CHANCE) {
    return { grid: forceNearMiss(grid), winningCells: [], totalPayout: 0, isJackpot: false, isNearMiss: true };
  }

  return { grid, winningCells: [], totalPayout: 0, isJackpot: false, isNearMiss: false };
}
