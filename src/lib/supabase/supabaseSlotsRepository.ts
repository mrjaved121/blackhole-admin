import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FREE_SPINS_AWARDED,
  FREE_SPINS_MULTIPLIER,
  FREE_SPINS_TRIGGER_COUNT,
  JACKPOT_CONTRIBUTION_RATE,
  JACKPOT_SEED,
  spinSlots,
} from "@/lib/games/slots";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import { mapSlotSpinRow } from "@/lib/supabase/mappers";
import { resolvePlayer } from "@/lib/supabase/playerResolution";
import type { SlotsRepository } from "@/lib/repositories/types";

async function findSlotGameId(supabase: SupabaseClient): Promise<string | undefined> {
  const { data } = await supabase.from("games").select("id").eq("app_entry_point", "slots").maybeSingle();
  return (data?.id as string | undefined) ?? undefined;
}

export const supabaseSlotsRepository: SlotsRepository = {
  async getOrCreatePlayerState({ guestId, accessToken }) {
    const supabase = getSupabaseServerClient();
    const player = await resolvePlayer(supabase, guestId, accessToken);
    return {
      playerId: player.id,
      balance: Number(player.slot_balance),
      jackpot: Number(player.slot_jackpot_pot),
      freeSpinsRemaining: Number(player.slot_free_spins_remaining),
    };
  },

  async play({ guestId, accessToken, bet, settings }) {
    if (!Number.isFinite(bet) || bet < settings.minBet || bet > settings.maxBet) {
      throw new Error(`Bet must be between ${settings.minBet} and ${settings.maxBet} credits`);
    }

    const supabase = getSupabaseServerClient();
    // player and gameId are independent lookups.
    const [player, gameId] = await Promise.all([resolvePlayer(supabase, guestId, accessToken), findSlotGameId(supabase)]);

    const isFreeSpin = Number(player.slot_free_spins_remaining) > 0;
    const betCharged = isFreeSpin ? 0 : bet;
    if (!isFreeSpin && bet > Number(player.slot_balance)) throw new Error("Insufficient balance");

    const outcome = spinSlots({ bet, payoutMultiplier: isFreeSpin ? FREE_SPINS_MULTIPLIER : 1.0, rtp: settings.rtp });

    let jackpotPot = Number(player.slot_jackpot_pot);
    let jackpotPayout = 0;
    if (outcome.isJackpot) {
      jackpotPayout = jackpotPot;
      jackpotPot = JACKPOT_SEED;
    } else {
      jackpotPot += Math.round(bet * JACKPOT_CONTRIBUTION_RATE);
    }
    const totalPayout = outcome.totalPayout + jackpotPayout;
    const won = totalPayout > 0;

    let lossStreak = won ? 0 : Number(player.slot_loss_streak) + 1;
    let freeSpinsRemaining = isFreeSpin
      ? Number(player.slot_free_spins_remaining) - 1
      : Number(player.slot_free_spins_remaining);
    if (lossStreak >= FREE_SPINS_TRIGGER_COUNT) {
      freeSpinsRemaining += FREE_SPINS_AWARDED;
      lossStreak = 0;
    }

    const newBalance = Number(player.slot_balance) - betCharged + totalPayout;
    const middleRow = outcome.grid[1];

    // Balance debit, spin-history log, wager/payout transactions, and the
    // games-aggregate read are all independent of each other's results —
    // batching them cuts this call's critical path from up to 8 sequential
    // Supabase round-trips down to about 3.
    const [updateResult, historyResult, , , gameRow] = await Promise.all([
      supabase
        .from("players")
        .update({
          slot_balance: newBalance,
          slot_jackpot_pot: jackpotPot,
          slot_free_spins_remaining: freeSpinsRemaining,
          slot_loss_streak: lossStreak,
          total_wagered: Number(player.total_wagered) + betCharged,
          games_played: Number(player.games_played) + 1,
          last_active_at: new Date().toISOString(),
        })
        .eq("id", player.id),
      supabase.from("spin_history").insert({
        player_id: player.id,
        bet: betCharged,
        win_amount: totalPayout,
        is_win: won,
        jackpot_hit: outcome.isJackpot,
        outcome: middleRow.join(" "),
        symbols: middleRow,
      }),
      gameId && betCharged > 0
        ? supabase.from("transactions").insert({
            player_id: player.id,
            game_id: gameId,
            type: "wager",
            status: "completed",
            amount: -betCharged,
          })
        : Promise.resolve(),
      gameId && totalPayout > 0
        ? supabase.from("transactions").insert({
            player_id: player.id,
            game_id: gameId,
            type: outcome.isJackpot ? "bonus" : "payout",
            status: "completed",
            amount: totalPayout,
          })
        : Promise.resolve(),
      gameId
        ? supabase.from("games").select("total_sessions, total_wagered, total_payout").eq("id", gameId).maybeSingle()
        : Promise.resolve(null),
    ]);
    if (updateResult.error) throw new Error(`Supabase slots.play balance update failed: ${updateResult.error.message}`);
    if (historyResult.error) {
      throw new Error(`Supabase slots.play history insert failed: ${historyResult.error.message}`);
    }

    if (gameId && gameRow?.data) {
      await supabase
        .from("games")
        .update({
          total_sessions: Number(gameRow.data.total_sessions) + 1,
          total_wagered: Number(gameRow.data.total_wagered) + betCharged,
          total_payout: Number(gameRow.data.total_payout) + totalPayout,
        })
        .eq("id", gameId);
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

  async grantBonus({ guestId, accessToken, amount, reason }) {
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("amount must be a positive number");

    const supabase = getSupabaseServerClient();
    const player = await resolvePlayer(supabase, guestId, accessToken);
    const newBalance = Number(player.slot_balance) + amount;

    const [updateResult] = await Promise.all([
      supabase
        .from("players")
        .update({ slot_balance: newBalance, last_active_at: new Date().toISOString() })
        .eq("id", player.id),
      (async () => {
        const gameId = await findSlotGameId(supabase);
        await supabase.from("transactions").insert({
          player_id: player.id,
          game_id: gameId ?? null,
          type: "bonus",
          status: "completed",
          amount,
          note: reason,
        });
      })(),
    ]);
    if (updateResult.error) throw new Error(`Supabase slots.grantBonus balance update failed: ${updateResult.error.message}`);

    return {
      balance: newBalance,
      jackpot: Number(player.slot_jackpot_pot),
      freeSpinsRemaining: Number(player.slot_free_spins_remaining),
    };
  },

  async getStats(playerId) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("spin_history")
      .select("bet, win_amount, is_win, jackpot_hit")
      .eq("player_id", playerId);
    if (error) throw new Error(`Supabase slots.getStats failed: ${error.message}`);

    const rows = data ?? [];
    const totalWagered = rows.reduce((sum, r) => sum + Number(r.bet), 0);
    const totalWon = rows.reduce((sum, r) => sum + Number(r.win_amount), 0);
    return {
      totalSpins: rows.length,
      totalWagered,
      totalWon,
      winCount: rows.filter((r) => r.is_win).length,
      jackpotCount: rows.filter((r) => r.jackpot_hit).length,
      netResult: totalWon - totalWagered,
    };
  },

  async getHistory(playerId, { page, pageSize }) {
    const supabase = getSupabaseServerClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await supabase
      .from("spin_history")
      .select("*", { count: "exact" })
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) throw new Error(`Supabase slots.getHistory failed: ${error.message}`);

    return { items: (data ?? []).map(mapSlotSpinRow), total: count ?? 0 };
  },
};
