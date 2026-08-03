import type { SupabaseClient } from "@supabase/supabase-js";
import { updatePlayerAtomic } from "@/lib/supabase/atomicBalance";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import { mapGameRoundRow } from "@/lib/supabase/mappers";
import { resolvePlayer } from "@/lib/supabase/playerResolution";
import { resolveGameRoundOutcome } from "@/lib/games/resolveGameRoundOutcome";
import type { GameRoundRepository } from "@/lib/repositories/types";
import type { GameRoundType } from "@/lib/types";

async function findGameId(supabase: SupabaseClient, entryPoint: GameRoundType): Promise<string | undefined> {
  const { data } = await supabase.from("games").select("id").eq("app_entry_point", entryPoint).maybeSingle();
  return (data?.id as string | undefined) ?? undefined;
}

export const supabaseGameRoundRepository: GameRoundRepository = {
  async play({ gameType, guestId, accessToken, bet, settings }) {
    const supabase = getSupabaseServerClient();
    // player and gameId are independent lookups.
    const [player, gameId] = await Promise.all([
      resolvePlayer(supabase, guestId, accessToken),
      findGameId(supabase, gameType),
    ]);
    const balance = Number(player.credit_balance);
    if (balance < bet) throw new Error("Insufficient balance");

    // Decide the outcome only after the balance check, so a rejected bet
    // never consumes an RNG draw. Fixed once here — only the balance write
    // below retries under contention, never the RNG itself.
    const { result, winAmount } = resolveGameRoundOutcome(gameType, bet, settings);

    // Atomic debit+credit in one write — see updatePlayerAtomic's doc
    // comment for the read-modify-write race this replaces (confirmed
    // live: concurrent requests on one account could each read the same
    // starting balance and the second write would silently clobber the
    // first, losing a deduction while still returning a valid outcome).
    const updatedPlayer = await updatePlayerAtomic(supabase, player.id, (fresh) => {
      const freshBalance = Number(fresh.credit_balance);
      if (freshBalance < bet) throw new Error("Insufficient balance");
      return {
        patch: {
          credit_balance: freshBalance - bet + winAmount,
          total_wagered: Number(fresh.total_wagered) + bet,
          games_played: Number(fresh.games_played) + 1,
          last_active_at: new Date().toISOString(),
        },
        guardColumn: "credit_balance",
      };
    });
    const newBalance = Number(updatedPlayer.credit_balance);

    // The round-history insert, the wager transaction, and the
    // games-aggregate read are all independent of each other's results.
    const [roundResult, wagerResult, gameRow] = await Promise.all([
      supabase
        .from("game_rounds")
        .insert({ player_id: player.id, game_type: gameType, bet_amount: bet, win_amount: winAmount, result })
        .select("id")
        .single(),
      gameId
        ? supabase
            .from("transactions")
            .insert({ player_id: player.id, game_id: gameId, type: "wager", status: "completed", amount: -bet })
            .select("id")
            .single()
        : Promise.resolve(null),
      gameId
        ? supabase.from("games").select("total_sessions, total_wagered, total_payout").eq("id", gameId).maybeSingle()
        : Promise.resolve(null),
    ]);
    if (roundResult.error) throw new Error(`Supabase gameRound.play round insert failed: ${roundResult.error.message}`);

    let transactionId = roundResult.data.id as string;
    if (gameId) {
      if (wagerResult?.error) throw new Error(`Supabase gameRound.play wager insert failed: ${wagerResult.error.message}`);
      transactionId = wagerResult!.data!.id as string;

      // Best-effort follow-ups (payout log + games aggregate), same
      // never-block-the-response leniency the original sequential code had
      // (neither's error was checked there either).
      await Promise.all([
        winAmount > 0
          ? supabase.from("transactions").insert({
              player_id: player.id,
              game_id: gameId,
              type: "payout",
              status: "completed",
              amount: winAmount,
            })
          : Promise.resolve(),
        gameRow?.data
          ? supabase
              .from("games")
              .update({
                total_sessions: Number(gameRow.data.total_sessions) + 1,
                total_wagered: Number(gameRow.data.total_wagered) + bet,
                total_payout: Number(gameRow.data.total_payout) + winAmount,
              })
              .eq("id", gameId)
          : Promise.resolve(),
      ]);
    }

    return { result, winAmount, newBalance, transactionId };
  },

  async getStats(playerId, gameType) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("game_rounds")
      .select("bet_amount, win_amount")
      .eq("player_id", playerId)
      .eq("game_type", gameType);
    if (error) throw new Error(`Supabase gameRound.getStats failed: ${error.message}`);

    const rows = data ?? [];
    const totalWagered = rows.reduce((sum, r) => sum + Number(r.bet_amount), 0);
    const totalWon = rows.reduce((sum, r) => sum + Number(r.win_amount), 0);
    return {
      totalRounds: rows.length,
      totalWagered,
      totalWon,
      winCount: rows.filter((r) => Number(r.win_amount) > 0).length,
      netResult: totalWon - totalWagered,
    };
  },

  async getHistory(playerId, gameType, { page, pageSize }) {
    const supabase = getSupabaseServerClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await supabase
      .from("game_rounds")
      .select("*", { count: "exact" })
      .eq("player_id", playerId)
      .eq("game_type", gameType)
      .order("created_at", { ascending: false })
      .range(from, to);
    if (error) throw new Error(`Supabase gameRound.getHistory failed: ${error.message}`);

    return { items: (data ?? []).map(mapGameRoundRow), total: count ?? 0 };
  },
};
