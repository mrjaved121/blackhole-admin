import type { MissionPeriod } from "@/lib/types";

/**
 * A fixed sentinel used as reward_claims.period_start for achievements
 * (which never repeat) — every claim attempt for the same achievement
 * lands on the same period_start, so the table's unique constraint
 * (player, catalog_type, catalog_id, period_start) is what makes an
 * achievement claimable exactly once, ever.
 */
export const LIFETIME_PERIOD_START = new Date(0);

/**
 * Calendar-boundary period start (UTC), not a rolling N-hours-since-
 * last-check window like the original client-side implementation used —
 * simpler to reason about and to display ("resets at midnight UTC")
 * without needing to track a per-player rollover timestamp server-side.
 * Daily resets at UTC midnight; weekly resets at UTC Monday midnight.
 */
export function currentPeriodStart(period: MissionPeriod, now: Date = new Date()): Date {
  if (period === "daily") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const dayOfWeek = now.getUTCDay(); // 0 = Sunday
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday));
  return monday;
}
