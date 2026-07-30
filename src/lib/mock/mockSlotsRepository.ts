import { randomUUID } from "crypto";
import {
  FREE_SPINS_AWARDED,
  FREE_SPINS_MULTIPLIER,
  FREE_SPINS_TRIGGER_COUNT,
  JACKPOT_CONTRIBUTION_RATE,
  JACKPOT_SEED,
  spinSlots,
} from "@/lib/games/slots";
import { mockLatency } from "@/lib/mock/delay";
import { findOrCreateGuestPlayer } from "@/lib/mock/playerResolution";
import { seedGames, seedTransactions } from "@/lib/mock/seedData";
import type { SlotsRepository } from "@/lib/repositories/types";
import type { Player, SlotSpinEntry, Transaction } from "@/lib/types";

// Module-level singleton: same "resets on restart" tradeoff the rest of
// the mock data layer already has.
const spinHistory: SlotSpinEntry[] = [];

function findSlotGameId(): string | undefined {
  return seedGames.find((g) => g.appEntryPoint === "slots")?.id;
}

// Mock mode has no real Supabase Auth to verify a JWT against — like
// mockCrashRepository, accessToken is accepted for interface compliance
// but resolution always falls back to guestId.
function resolvePlayer(guestId: string): Player {
  return findOrCreateGuestPlayer(guestId);
}

function recordTransaction(player: Player, type: "wager" | "payout" | "bonus", amount: number): void {
  const txn: Transaction = {
    id: `tx_${randomUUID().slice(0, 8)}`,
    playerId: player.id,
    playerName: player.displayName,
    type,
    status: "completed",
    amount,
    gameId: findSlotGameId(),
    gameName: "Nova Slots",
    createdAt: new Date().toISOString(),
  };
  seedTransactions.unshift(txn);
}

export const mockSlotsRepository: SlotsRepository = {
  async getOrCreatePlayerState({ guestId }) {
    await mockLatency();
    const player = resolvePlayer(guestId);
    return {
      playerId: player.id,
      balance: player.slotBalance,
      jackpot: player.slotJackpotPot,
      freeSpinsRemaining: player.slotFreeSpinsRemaining,
    };
  },

  async play({ guestId, bet, settings }) {
    await mockLatency();
    if (!Number.isFinite(bet) || bet < settings.minBet || bet > settings.maxBet) {
      throw new Error(`Bet must be between ${settings.minBet} and ${settings.maxBet} credits`);
    }

    const player = resolvePlayer(guestId);
    const isFreeSpin = player.slotFreeSpinsRemaining > 0;
    const betCharged = isFreeSpin ? 0 : bet;
    if (!isFreeSpin && bet > player.slotBalance) throw new Error("Insufficient balance");

    const outcome = spinSlots({ bet, payoutMultiplier: isFreeSpin ? FREE_SPINS_MULTIPLIER : 1.0, rtp: settings.rtp });

    let jackpotPot = player.slotJackpotPot;
    let jackpotPayout = 0;
    if (outcome.isJackpot) {
      jackpotPayout = jackpotPot;
      jackpotPot = JACKPOT_SEED;
    } else {
      jackpotPot += Math.round(bet * JACKPOT_CONTRIBUTION_RATE);
    }
    const totalPayout = outcome.totalPayout + jackpotPayout;
    const won = totalPayout > 0;

    let lossStreak = won ? 0 : player.slotLossStreak + 1;
    let freeSpinsRemaining = isFreeSpin ? player.slotFreeSpinsRemaining - 1 : player.slotFreeSpinsRemaining;
    if (lossStreak >= FREE_SPINS_TRIGGER_COUNT) {
      freeSpinsRemaining += FREE_SPINS_AWARDED;
      lossStreak = 0;
    }

    const newBalance = player.slotBalance - betCharged + totalPayout;
    player.slotBalance = newBalance;
    player.slotJackpotPot = jackpotPot;
    player.slotFreeSpinsRemaining = freeSpinsRemaining;
    player.slotLossStreak = lossStreak;
    player.totalWagered += betCharged;
    player.gamesPlayed += 1;
    player.lastActiveAt = new Date().toISOString();

    const middleRow = outcome.grid[1];
    spinHistory.unshift({
      id: `sp_${randomUUID().slice(0, 8)}`,
      playerId: player.id,
      bet: betCharged,
      winAmount: totalPayout,
      isWin: won,
      isJackpot: outcome.isJackpot,
      outcome: middleRow.join(" "),
      symbols: middleRow,
      createdAt: new Date().toISOString(),
    });

    if (betCharged > 0) recordTransaction(player, "wager", -betCharged);
    if (totalPayout > 0) recordTransaction(player, outcome.isJackpot ? "bonus" : "payout", totalPayout);

    const game = seedGames.find((g) => g.appEntryPoint === "slots");
    if (game) {
      game.totalSessions += 1;
      game.totalWagered += betCharged;
      game.totalPayout += totalPayout;
    }

    return {
      spin: {
        grid: outcome.grid,
        winningCells: outcome.winningCells,
        linePayout: outcome.totalPayout,
        jackpotPayout,
        totalPayout,
        isJackpot: outcome.isJackpot,
        isNearMiss: outcome.isNearMiss,
        isFreeSpin,
      },
      balance: newBalance,
      jackpot: jackpotPot,
      freeSpinsRemaining,
    };
  },

  async grantBonus({ guestId, amount, reason }) {
    await mockLatency();
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("amount must be a positive number");
    const player = resolvePlayer(guestId);

    player.slotBalance += amount;
    player.lastActiveAt = new Date().toISOString();

    const txn: Transaction = {
      id: `tx_${randomUUID().slice(0, 8)}`,
      playerId: player.id,
      playerName: player.displayName,
      type: "bonus",
      status: "completed",
      amount,
      gameId: findSlotGameId(),
      gameName: "Nova Slots",
      note: reason,
      createdAt: new Date().toISOString(),
    };
    seedTransactions.unshift(txn);

    return { balance: player.slotBalance, jackpot: player.slotJackpotPot, freeSpinsRemaining: player.slotFreeSpinsRemaining };
  },

  async getStats(playerId) {
    await mockLatency();
    const rows = spinHistory.filter((s) => s.playerId === playerId);
    const totalWagered = rows.reduce((sum, r) => sum + r.bet, 0);
    const totalWon = rows.reduce((sum, r) => sum + r.winAmount, 0);
    return {
      totalSpins: rows.length,
      totalWagered,
      totalWon,
      winCount: rows.filter((r) => r.isWin).length,
      jackpotCount: rows.filter((r) => r.isJackpot).length,
      netResult: totalWon - totalWagered,
    };
  },

  async getHistory(playerId, { page, pageSize }) {
    await mockLatency();
    const rows = spinHistory.filter((s) => s.playerId === playerId);
    const start = (page - 1) * pageSize;
    return { items: rows.slice(start, start + pageSize), total: rows.length };
  },
};
