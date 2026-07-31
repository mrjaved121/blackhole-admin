import { corsError, corsJson, corsPreflight } from "@/lib/http/publicApiCors";
import { getRewardsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Public, read-only catalog — mission/achievement definitions and daily
 * bonus settings, same response for every caller (no per-player progress;
 * see /api/public/rewards/progress for that). Lets the mobile app render
 * missions/achievements/daily-bonus from server-owned data instead of the
 * hardcoded Dart consts it used before — see supabase/schema.sql's
 * mission_definitions doc comment for why that changed. Only active
 * entries are exposed; inactive ones are an admin-only concept (see
 * /api/rewards/missions).
 */
export async function GET() {
  try {
    const repo = getRewardsRepository();
    const [missions, achievements, dailyBonus] = await Promise.all([
      repo.listMissions(),
      repo.listAchievements(),
      repo.getDailyBonusSettings(),
    ]);
    return corsJson({
      missions: missions.filter((m) => m.active),
      achievements: achievements.filter((a) => a.active),
      dailyBonus: dailyBonus.active ? dailyBonus : null,
    });
  } catch (error) {
    return corsError(error, 500);
  }
}
