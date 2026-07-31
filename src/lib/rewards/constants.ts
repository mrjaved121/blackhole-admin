import type { MissionPeriod, RewardMetric } from "@/lib/types";

export const REWARD_METRICS: RewardMetric[] = [
  "slots_spins",
  "slots_wins",
  "slots_lifetime_winnings",
  "slots_jackpots",
  "slots_best_single_win",
  "any_game_rounds",
  "any_game_wins",
  "any_game_big_wins",
  "games_explored",
];

export const MISSION_PERIODS: MissionPeriod[] = ["daily", "weekly"];

/** Short human-readable label for each metric — shared by the admin CRUD forms. */
export const REWARD_METRIC_LABELS: Record<RewardMetric, string> = {
  slots_spins: "Slot spins",
  slots_wins: "Slot wins",
  slots_lifetime_winnings: "Slot lifetime winnings (coins)",
  slots_jackpots: "Slot jackpots hit",
  slots_best_single_win: "Best single slot win (coins, lifetime)",
  any_game_rounds: "Rounds played (any game)",
  any_game_wins: "Rounds won (any game)",
  any_game_big_wins: "5x+ wins (any game)",
  games_explored: "Distinct games played (lifetime, max 5)",
};
