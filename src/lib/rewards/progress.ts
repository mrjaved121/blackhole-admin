import type { SupabaseClient } from "@supabase/supabase-js";
import type { RewardMetric } from "@/lib/types";

/**
 * Computes a player's current value for `metric`, entirely from the
 * server's own round-history tables (crash_rounds/crossing_rounds/
 * spin_history/game_rounds) — never from anything the client reports.
 * This is the whole point of the server-owned catalog (see
 * supabase/schema.sql's mission_definitions doc comment): a modified
 * client can lie about having played, but it can't make a round it never
 * played appear in these tables.
 *
 * `periodStart`: null means lifetime (achievements); a Date means "only
 * count activity at/after this instant" (missions/daily bonus, filtered
 * on each table's own resolution/creation timestamp).
 */
export async function computeMetricValue(
  supabase: SupabaseClient,
  playerId: string,
  metric: RewardMetric,
  periodStart: Date | null,
): Promise<number> {
  switch (metric) {
    case "slots_spins":
      return countSpins(supabase, playerId, periodStart, {});
    case "slots_wins":
      return countSpins(supabase, playerId, periodStart, { isWin: true });
    case "slots_jackpots":
      return countSpins(supabase, playerId, periodStart, { jackpotHit: true });
    case "slots_lifetime_winnings":
      return sumSpinWinnings(supabase, playerId, periodStart);
    case "slots_best_single_win":
      return maxSingleSpinWin(supabase, playerId);
    case "any_game_rounds":
      return sumAcrossGames(supabase, playerId, periodStart, "rounds");
    case "any_game_wins":
      return sumAcrossGames(supabase, playerId, periodStart, "wins");
    case "any_game_big_wins":
      return sumAcrossGames(supabase, playerId, periodStart, "bigWins");
    case "games_explored":
      return countGamesExplored(supabase, playerId);
  }
}

/** payout/stake >= this counts as a "big win" — matches the mobile app's own PlayerStatsNotifier.bigWinMultiplier. */
const BIG_WIN_MULTIPLIER = 5;

async function countSpins(
  supabase: SupabaseClient,
  playerId: string,
  periodStart: Date | null,
  filter: { isWin?: boolean; jackpotHit?: boolean },
): Promise<number> {
  let query = supabase
    .from("spin_history")
    .select("id", { count: "exact", head: true })
    .eq("player_id", playerId);
  if (filter.isWin) query = query.eq("is_win", true);
  if (filter.jackpotHit) query = query.eq("jackpot_hit", true);
  if (periodStart) query = query.gte("created_at", periodStart.toISOString());
  const { count, error } = await query;
  if (error) throw new Error(`Supabase rewards.countSpins failed: ${error.message}`);
  return count ?? 0;
}

async function sumSpinWinnings(
  supabase: SupabaseClient,
  playerId: string,
  periodStart: Date | null,
): Promise<number> {
  let query = supabase.from("spin_history").select("win_amount").eq("player_id", playerId).limit(10000);
  if (periodStart) query = query.gte("created_at", periodStart.toISOString());
  const { data, error } = await query;
  if (error) throw new Error(`Supabase rewards.sumSpinWinnings failed: ${error.message}`);
  return (data ?? []).reduce((sum, row) => sum + Number((row as { win_amount: number }).win_amount), 0);
}

async function maxSingleSpinWin(supabase: SupabaseClient, playerId: string): Promise<number> {
  const { data, error } = await supabase
    .from("spin_history")
    .select("win_amount")
    .eq("player_id", playerId)
    .order("win_amount", { ascending: false })
    .limit(1);
  if (error) throw new Error(`Supabase rewards.maxSingleSpinWin failed: ${error.message}`);
  return data?.[0] ? Number((data[0] as { win_amount: number }).win_amount) : 0;
}

/**
 * The 4 tables backing "any game" metrics have different shapes (see
 * schema.sql), so each needs its own query rather than one shared one.
 * Run in parallel and summed — `kind` picks which filter applies per
 * table (a "win"/"big win" means something different in a resolved-
 * instantly game like Wheel vs. a cash-out game like Crash).
 */
async function sumAcrossGames(
  supabase: SupabaseClient,
  playerId: string,
  periodStart: Date | null,
  kind: "rounds" | "wins" | "bigWins",
): Promise<number> {
  const iso = periodStart?.toISOString();

  // Crash/Crossing: a "round" is any resolved (non-pending), non-voided
  // row; "won" = status 'collected' (cashing out always pays > 0, unlike
  // a bust); "big win" additionally requires resolved_multiplier >= 5x.
  // Both are simple head-count queries regardless of `kind` — no column
  // shape changes needed the way spins/game_rounds need for "bigWins".
  async function cashOutGameCount(table: "crash_rounds" | "crossing_rounds", timeColumn: "resolved_at"): Promise<number> {
    let query = supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("player_id", playerId)
      .eq("voided", false)
      .neq("status", "pending");
    if (kind === "wins" || kind === "bigWins") query = query.eq("status", "collected");
    if (kind === "bigWins") query = query.gte("resolved_multiplier", BIG_WIN_MULTIPLIER);
    if (iso) query = query.gte(timeColumn, iso);
    const { count, error } = await query;
    if (error) throw new Error(`Supabase rewards.sumAcrossGames(${table}) failed: ${error.message}`);
    return count ?? 0;
  }

  // "win_amount >= bet * N" can't be expressed as a single PostgREST
  // filter (both sides are columns), so bigWins pulls rows and checks
  // client-side instead of using a head-count query — bounded by the
  // period-scoped (or lifetime-but-lower-volume) row count, same tradeoff
  // as sumSpinWinnings/maxSingleSpinWin.
  async function spinCount(): Promise<number> {
    if (kind === "bigWins") {
      let query = supabase.from("spin_history").select("bet, win_amount").eq("player_id", playerId).limit(10000);
      if (iso) query = query.gte("created_at", iso);
      const { data, error } = await query;
      if (error) throw new Error(`Supabase rewards.sumAcrossGames(spin_history) failed: ${error.message}`);
      return (data ?? []).filter((r) => r.win_amount >= r.bet * BIG_WIN_MULTIPLIER).length;
    }
    let query = supabase.from("spin_history").select("id", { count: "exact", head: true }).eq("player_id", playerId);
    if (kind === "wins") query = query.eq("is_win", true);
    if (iso) query = query.gte("created_at", iso);
    const { count, error } = await query;
    if (error) throw new Error(`Supabase rewards.sumAcrossGames(spin_history) failed: ${error.message}`);
    return count ?? 0;
  }

  async function gameRoundsCount(): Promise<number> {
    if (kind === "bigWins") {
      let query = supabase.from("game_rounds").select("bet_amount, win_amount").eq("player_id", playerId).limit(10000);
      if (iso) query = query.gte("created_at", iso);
      const { data, error } = await query;
      if (error) throw new Error(`Supabase rewards.sumAcrossGames(game_rounds) failed: ${error.message}`);
      return (data ?? []).filter((r) => r.win_amount >= r.bet_amount * BIG_WIN_MULTIPLIER).length;
    }
    let query = supabase.from("game_rounds").select("id", { count: "exact", head: true }).eq("player_id", playerId);
    if (kind === "wins") query = query.gt("win_amount", 0);
    if (iso) query = query.gte("created_at", iso);
    const { count, error } = await query;
    if (error) throw new Error(`Supabase rewards.sumAcrossGames(game_rounds) failed: ${error.message}`);
    return count ?? 0;
  }

  const counts = await Promise.all([
    cashOutGameCount("crash_rounds", "resolved_at"),
    cashOutGameCount("crossing_rounds", "resolved_at"),
    spinCount(),
    gameRoundsCount(),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}

/** Lifetime-only (period-agnostic) — how many of the 5 games this player has ever played at least one resolved round of. */
async function countGamesExplored(supabase: SupabaseClient, playerId: string): Promise<number> {
  const [crash, crossing, spins, wheel, scratch] = await Promise.all([
    supabase.from("crash_rounds").select("id", { count: "exact", head: true }).eq("player_id", playerId).neq("status", "pending"),
    supabase
      .from("crossing_rounds")
      .select("id", { count: "exact", head: true })
      .eq("player_id", playerId)
      .neq("status", "pending"),
    supabase.from("spin_history").select("id", { count: "exact", head: true }).eq("player_id", playerId),
    supabase
      .from("game_rounds")
      .select("id", { count: "exact", head: true })
      .eq("player_id", playerId)
      .eq("game_type", "wheel"),
    supabase
      .from("game_rounds")
      .select("id", { count: "exact", head: true })
      .eq("player_id", playerId)
      .eq("game_type", "scratch"),
  ]);
  for (const result of [crash, crossing, spins, wheel, scratch]) {
    if (result.error) throw new Error(`Supabase rewards.countGamesExplored failed: ${result.error.message}`);
  }
  return [crash, crossing, spins, wheel, scratch].filter((r) => (r.count ?? 0) > 0).length;
}
