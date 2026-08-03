import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FREE_SPINS_AWARDED,
  FREE_SPINS_MULTIPLIER,
  FREE_SPINS_TRIGGER_COUNT,
  JACKPOT_CONTRIBUTION_RATE,
  JACKPOT_SEED,
  spinSlots,
} from "@/lib/games/slots";
import { updatePlayerAtomic } from "@/lib/supabase/atomicBalance";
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

    // RNG outcome decided once here — never re-rolled on retry, only the
    // balance/jackpot/free-spins/loss-streak write below retries under
    // contention. See updatePlayerAtomic's doc comment for the
    // read-modify-write race this replaces (the same bug confirmed live
    // on Multiplier Climb: concurrent requests on one account can each
    // read the same starting values and the last write wins, silently
    // discarding the others' deductions).
    const outcome = spinSlots({ bet, payoutMultiplier: isFreeSpin ? FREE_SPINS_MULTIPLIER : 1.0, rtp: settings.rtp });

    // Captured from inside the atomic attempt that actually succeeds —
    // computeUpdate may run more than once under contention, but only the
    // winning attempt's values matter, and each attempt overwrites these
    // before updatePlayerAtomic returns.
    let jackpotPot = 0;
    let jackpotPayout = 0;
    let totalPayout = 0;
    let freeSpinsRemaining = 0;

    const updatedPlayer = await updatePlayerAtomic(supabase, player.id, (fresh) => {
      const freshBalance = Number(fresh.slot_balance);
      if (!isFreeSpin && freshBalance < bet) throw new Error("Insufficient balance");

      jackpotPot = Number(fresh.slot_jackpot_pot);
      jackpotPayout = 0;
      if (outcome.isJackpot) {
        jackpotPayout = jackpotPot;
        jackpotPot = JACKPOT_SEED;
      } else {
        jackpotPot += Math.round(bet * JACKPOT_CONTRIBUTION_RATE);
      }
      totalPayout = outcome.totalPayout + jackpotPayout;
      const won = totalPayout > 0;

      let lossStreak = won ? 0 : Number(fresh.slot_loss_streak) + 1;
      freeSpinsRemaining = isFreeSpin
        ? Math.max(0, Number(fresh.slot_free_spins_remaining) - 1)
        : Number(fresh.slot_free_spins_remaining);
      if (lossStreak >= FREE_SPINS_TRIGGER_COUNT) {
        freeSpinsRemaining += FREE_SPINS_AWARDED;
        lossStreak = 0;
      }

      return {
        patch: {
          slot_balance: freshBalance - betCharged + totalPayout,
          slot_jackpot_pot: jackpotPot,
          slot_free_spins_remaining: freeSpinsRemaining,
          slot_loss_streak: lossStreak,
          total_wagered: Number(fresh.total_wagered) + betCharged,
          games_played: Number(fresh.games_played) + 1,
          last_active_at: new Date().toISOString(),
        },
        guardColumn: "slot_balance",
      };
    });
    const newBalance = Number(updatedPlayer.slot_balance);
    const middleRow = outcome.grid[1];
    const won = totalPayout > 0;

    // Spin-history log, wager/payout transactions, and the games-aggregate
    // read are all independent of each other's results.
    const [historyResult, , , gameRow] = await Promise.all([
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
