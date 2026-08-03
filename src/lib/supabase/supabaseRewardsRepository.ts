import type { SupabaseClient } from "@supabase/supabase-js";
import { updatePlayerAtomic } from "@/lib/supabase/atomicBalance";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import { resolvePlayer } from "@/lib/supabase/playerResolution";
import { computeMetricValue } from "@/lib/rewards/progress";
import { currentPeriodStart, LIFETIME_PERIOD_START } from "@/lib/rewards/periods";
import type { RewardsRepository } from "@/lib/repositories/types";
import type {
  AchievementDefinition,
  DailyBonusSettings,
  MissionDefinition,
  MissionPeriod,
  RewardMetric,
  RewardProgressEntry,
} from "@/lib/types";

interface MissionRow {
  id: string;
  title: string;
  metric: RewardMetric;
  target: number;
  reward_coins: number;
  period: MissionPeriod;
  active: boolean;
  created_at: string;
  updated_at: string;
}

interface AchievementRow {
  id: string;
  title: string;
  description: string;
  metric: RewardMetric;
  target: number;
  reward_coins: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

interface DailyBonusRow {
  required_rounds: number;
  reward_coins: number;
  active: boolean;
  updated_at: string;
}

function toMission(row: MissionRow): MissionDefinition {
  return {
    id: row.id,
    title: row.title,
    metric: row.metric,
    target: row.target,
    rewardCoins: row.reward_coins,
    period: row.period,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toAchievement(row: AchievementRow): AchievementDefinition {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    metric: row.metric,
    target: row.target,
    rewardCoins: row.reward_coins,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDailyBonus(row: DailyBonusRow): DailyBonusSettings {
  return {
    requiredRounds: row.required_rounds,
    rewardCoins: row.reward_coins,
    active: row.active,
    updatedAt: row.updated_at,
  };
}

async function findSlotGameId(supabase: SupabaseClient): Promise<string | undefined> {
  const { data } = await supabase.from("games").select("id").eq("app_entry_point", "slots").maybeSingle();
  return (data?.id as string | undefined) ?? undefined;
}

export const supabaseRewardsRepository: RewardsRepository = {
  async listMissions() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase.from("mission_definitions").select("*").order("created_at");
    if (error) throw new Error(`Supabase rewards.listMissions failed: ${error.message}`);
    return (data as MissionRow[]).map(toMission);
  },

  async createMission({ id, title, metric, target, rewardCoins, period }) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("mission_definitions")
      .insert({ id, title, metric, target, reward_coins: rewardCoins, period })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error(`A mission with id "${id}" already exists`);
      throw new Error(`Supabase rewards.createMission failed: ${error.message}`);
    }
    return toMission(data as MissionRow);
  },

  async updateMission(id, patch) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("mission_definitions")
      .update({
        ...(patch.title !== undefined && { title: patch.title }),
        ...(patch.metric !== undefined && { metric: patch.metric }),
        ...(patch.target !== undefined && { target: patch.target }),
        ...(patch.rewardCoins !== undefined && { reward_coins: patch.rewardCoins }),
        ...(patch.period !== undefined && { period: patch.period }),
        ...(patch.active !== undefined && { active: patch.active }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase rewards.updateMission failed: ${error.message}`);
    return toMission(data as MissionRow);
  },

  async deleteMission(id) {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("mission_definitions").delete().eq("id", id);
    if (error) throw new Error(`Supabase rewards.deleteMission failed: ${error.message}`);
  },

  async listAchievements() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase.from("achievement_definitions").select("*").order("created_at");
    if (error) throw new Error(`Supabase rewards.listAchievements failed: ${error.message}`);
    return (data as AchievementRow[]).map(toAchievement);
  },

  async createAchievement({ id, title, description, metric, target, rewardCoins }) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("achievement_definitions")
      .insert({ id, title, description, metric, target, reward_coins: rewardCoins })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error(`An achievement with id "${id}" already exists`);
      throw new Error(`Supabase rewards.createAchievement failed: ${error.message}`);
    }
    return toAchievement(data as AchievementRow);
  },

  async updateAchievement(id, patch) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("achievement_definitions")
      .update({
        ...(patch.title !== undefined && { title: patch.title }),
        ...(patch.description !== undefined && { description: patch.description }),
        ...(patch.metric !== undefined && { metric: patch.metric }),
        ...(patch.target !== undefined && { target: patch.target }),
        ...(patch.rewardCoins !== undefined && { reward_coins: patch.rewardCoins }),
        ...(patch.active !== undefined && { active: patch.active }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase rewards.updateAchievement failed: ${error.message}`);
    return toAchievement(data as AchievementRow);
  },

  async deleteAchievement(id) {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("achievement_definitions").delete().eq("id", id);
    if (error) throw new Error(`Supabase rewards.deleteAchievement failed: ${error.message}`);
  },

  async getDailyBonusSettings() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase.from("daily_bonus_settings").select("*").eq("id", "default").single();
    if (error) throw new Error(`Supabase rewards.getDailyBonusSettings failed: ${error.message}`);
    return toDailyBonus(data as DailyBonusRow);
  },

  async updateDailyBonusSettings(patch) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("daily_bonus_settings")
      .update({
        ...(patch.requiredRounds !== undefined && { required_rounds: patch.requiredRounds }),
        ...(patch.rewardCoins !== undefined && { reward_coins: patch.rewardCoins }),
        ...(patch.active !== undefined && { active: patch.active }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", "default")
      .select("*")
      .single();
    if (error) throw new Error(`Supabase rewards.updateDailyBonusSettings failed: ${error.message}`);
    return toDailyBonus(data as DailyBonusRow);
  },

  async getProgress({ guestId, accessToken }) {
    const supabase = getSupabaseServerClient();
    const player = await resolvePlayer(supabase, guestId, accessToken);

    const [missionsResult, achievementsResult, dailyBonusResult, claimsResult] = await Promise.all([
      supabase.from("mission_definitions").select("*").eq("active", true),
      supabase.from("achievement_definitions").select("*").eq("active", true),
      supabase.from("daily_bonus_settings").select("*").eq("id", "default").maybeSingle(),
      supabase.from("reward_claims").select("catalog_type, catalog_id, period_start").eq("player_id", player.id),
    ]);
    if (missionsResult.error) throw new Error(`Supabase rewards.getProgress(missions) failed: ${missionsResult.error.message}`);
    if (achievementsResult.error) {
      throw new Error(`Supabase rewards.getProgress(achievements) failed: ${achievementsResult.error.message}`);
    }
    if (dailyBonusResult.error) {
      throw new Error(`Supabase rewards.getProgress(dailyBonus) failed: ${dailyBonusResult.error.message}`);
    }
    if (claimsResult.error) throw new Error(`Supabase rewards.getProgress(claims) failed: ${claimsResult.error.message}`);

    const claims = (claimsResult.data ?? []) as Array<{ catalog_type: string; catalog_id: string; period_start: string }>;
    const isClaimed = (catalogType: string, catalogId: string, periodStart: Date) =>
      claims.some(
        (c) => c.catalog_type === catalogType && c.catalog_id === catalogId && c.period_start === periodStart.toISOString(),
      );

    const missions = await Promise.all(
      ((missionsResult.data ?? []) as MissionRow[]).map(async (m): Promise<RewardProgressEntry> => {
        const periodStart = currentPeriodStart(m.period);
        const progress = await computeMetricValue(supabase, player.id, m.metric, periodStart);
        const claimed = isClaimed("mission", m.id, periodStart);
        return {
          id: m.id,
          progress: Math.min(progress, m.target),
          target: m.target,
          rewardCoins: m.reward_coins,
          claimed,
          eligible: progress >= m.target && !claimed,
        };
      }),
    );

    const achievements = await Promise.all(
      ((achievementsResult.data ?? []) as AchievementRow[]).map(async (a): Promise<RewardProgressEntry> => {
        const progress = await computeMetricValue(supabase, player.id, a.metric, null);
        // Cosmetic (no reward) achievements have nothing to "claim" — their
        // unlocked state is just progress >= target, recomputed live,
        // never persisted (see repositories/types.ts's RewardsRepository
        // doc comment). Only rewarded achievements go through reward_claims.
        const cosmetic = a.reward_coins === 0;
        const claimed = cosmetic ? progress >= a.target : isClaimed("achievement", a.id, LIFETIME_PERIOD_START);
        return {
          id: a.id,
          progress: Math.min(progress, a.target),
          target: a.target,
          rewardCoins: a.reward_coins,
          claimed,
          eligible: !cosmetic && progress >= a.target && !claimed,
        };
      }),
    );

    const dailyBonusRow = dailyBonusResult.data as DailyBonusRow | null;
    let dailyBonus: RewardProgressEntry;
    if (dailyBonusRow?.active) {
      const periodStart = currentPeriodStart("daily");
      const progress = await computeMetricValue(supabase, player.id, "any_game_rounds", periodStart);
      const claimed = isClaimed("daily_bonus", "default", periodStart);
      dailyBonus = {
        id: "default",
        progress: Math.min(progress, dailyBonusRow.required_rounds),
        target: dailyBonusRow.required_rounds,
        rewardCoins: dailyBonusRow.reward_coins,
        claimed,
        eligible: progress >= dailyBonusRow.required_rounds && !claimed,
      };
    } else {
      dailyBonus = { id: "default", progress: 0, target: 0, rewardCoins: 0, claimed: false, eligible: false };
    }

    return { missions, achievements, dailyBonus };
  },

  async claim({ guestId, accessToken, catalogType, catalogId }) {
    const supabase = getSupabaseServerClient();
    const player = await resolvePlayer(supabase, guestId, accessToken);

    let metric: RewardMetric;
    let target: number;
    let rewardCoins: number;
    let periodStart: Date;

    if (catalogType === "mission") {
      const { data, error } = await supabase
        .from("mission_definitions")
        .select("*")
        .eq("id", catalogId)
        .eq("active", true)
        .maybeSingle();
      if (error) throw new Error(`Supabase rewards.claim(mission lookup) failed: ${error.message}`);
      if (!data) throw new Error("Mission not found or no longer active");
      const row = data as MissionRow;
      metric = row.metric;
      target = row.target;
      rewardCoins = row.reward_coins;
      periodStart = currentPeriodStart(row.period);
    } else if (catalogType === "achievement") {
      const { data, error } = await supabase
        .from("achievement_definitions")
        .select("*")
        .eq("id", catalogId)
        .eq("active", true)
        .maybeSingle();
      if (error) throw new Error(`Supabase rewards.claim(achievement lookup) failed: ${error.message}`);
      if (!data) throw new Error("Achievement not found or no longer active");
      const row = data as AchievementRow;
      if (row.reward_coins <= 0) throw new Error("This achievement has no reward to claim");
      metric = row.metric;
      target = row.target;
      rewardCoins = row.reward_coins;
      periodStart = LIFETIME_PERIOD_START;
    } else {
      const { data, error } = await supabase.from("daily_bonus_settings").select("*").eq("id", "default").single();
      if (error) throw new Error(`Supabase rewards.claim(dailyBonus lookup) failed: ${error.message}`);
      const row = data as DailyBonusRow;
      if (!row.active) throw new Error("Daily bonus is currently disabled");
      metric = "any_game_rounds";
      target = row.required_rounds;
      rewardCoins = row.reward_coins;
      periodStart = currentPeriodStart("daily");
    }

    const progress = await computeMetricValue(supabase, player.id, metric, periodStart);
    if (progress < target) throw new Error(`Not eligible yet (${progress}/${target})`);

    const { data: existingClaim, error: existingError } = await supabase
      .from("reward_claims")
      .select("id")
      .eq("player_id", player.id)
      .eq("catalog_type", catalogType)
      .eq("catalog_id", catalogId)
      .eq("period_start", periodStart.toISOString())
      .maybeSingle();
    if (existingError) throw new Error(`Supabase rewards.claim(existing check) failed: ${existingError.message}`);
    if (existingClaim) throw new Error("Already claimed");

    const { error: claimError } = await supabase.from("reward_claims").insert({
      player_id: player.id,
      catalog_type: catalogType,
      catalog_id: catalogId,
      period_start: periodStart.toISOString(),
      reward_coins: rewardCoins,
    });
    if (claimError) {
      // 23505 = unique_violation — a concurrent request already claimed
      // this exact (player, catalog, period) between the check above and
      // this insert. The pre-check is for a friendly error message in the
      // common case; this is the actual race-safety net.
      if (claimError.code === "23505") throw new Error("Already claimed");
      throw new Error(`Supabase rewards.claim(record) failed: ${claimError.message}`);
    }

    // Atomic credit — see updatePlayerAtomic's doc comment. The
    // reward_claims unique constraint above already stops this exact
    // reward from being claimed twice; this guards the balance write
    // itself against racing a concurrent spin or a different claim on the
    // same account.
    const updatedPlayer = await updatePlayerAtomic(supabase, player.id, (fresh) => ({
      patch: {
        slot_balance: Number(fresh.slot_balance) + rewardCoins,
        last_active_at: new Date().toISOString(),
      },
      guardColumn: "slot_balance",
    }));
    const newSlotBalance = Number(updatedPlayer.slot_balance);

    const gameId = await findSlotGameId(supabase);
    await supabase.from("transactions").insert({
      player_id: player.id,
      game_id: gameId ?? null,
      type: "bonus",
      status: "completed",
      amount: rewardCoins,
      note: `${catalogType}:${catalogId}`,
    });

    return { rewardCoins, newSlotBalance };
  },
};
