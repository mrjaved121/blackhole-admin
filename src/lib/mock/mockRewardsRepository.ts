import { mockLatency } from "@/lib/mock/delay";
import type { RewardsRepository } from "@/lib/repositories/types";
import type { AchievementDefinition, DailyBonusSettings, MissionDefinition } from "@/lib/types";

// Module-level singletons, same "resets on restart" tradeoff as the rest
// of the mock data layer. Seeded with the same catalog as
// supabase/schema.sql's mission_definitions/achievement_definitions
// inserts, so the two data sources start out showing the same thing.
const missions: MissionDefinition[] = [
  { id: "daily_spin_10", title: "Spin 10 Times", metric: "slots_spins", target: 10, rewardCoins: 50, period: "daily", active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "daily_win_500", title: "Win 500 Coins", metric: "slots_lifetime_winnings", target: 500, rewardCoins: 100, period: "daily", active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "daily_win_3", title: "Win 3 Spins", metric: "slots_wins", target: 3, rewardCoins: 75, period: "daily", active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "weekly_spin_100", title: "Play 100 Spins", metric: "slots_spins", target: 100, rewardCoins: 300, period: "weekly", active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "weekly_jackpot_1", title: "Win the Jackpot Once", metric: "slots_jackpots", target: 1, rewardCoins: 500, period: "weekly", active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];

const achievements: AchievementDefinition[] = [
  { id: "first_win", title: "First Win", description: "Win your first spin", metric: "slots_wins", target: 1, rewardCoins: 0, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "century_club", title: "100 Spins", description: "Play 100 total spins", metric: "slots_spins", target: 100, rewardCoins: 0, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: "jackpot_winner", title: "Jackpot Winner", description: "Hit the jackpot once", metric: "slots_jackpots", target: 1, rewardCoins: 0, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];

const dailyBonus: DailyBonusSettings = {
  requiredRounds: 10,
  rewardCoins: 100,
  active: true,
  updatedAt: new Date().toISOString(),
};

function touchMission(m: MissionDefinition): MissionDefinition {
  return { ...m, updatedAt: new Date().toISOString() };
}

export const mockRewardsRepository: RewardsRepository = {
  async listMissions() {
    await mockLatency();
    return [...missions];
  },

  async createMission(input) {
    await mockLatency();
    if (missions.some((m) => m.id === input.id)) throw new Error(`A mission with id "${input.id}" already exists`);
    const now = new Date().toISOString();
    const mission: MissionDefinition = { ...input, active: true, createdAt: now, updatedAt: now };
    missions.push(mission);
    return mission;
  },

  async updateMission(id, patch) {
    await mockLatency();
    const index = missions.findIndex((m) => m.id === id);
    if (index === -1) throw new Error(`Mission ${id} not found`);
    missions[index] = touchMission({ ...missions[index], ...patch });
    return missions[index];
  },

  async deleteMission(id) {
    await mockLatency();
    const index = missions.findIndex((m) => m.id === id);
    if (index === -1) throw new Error(`Mission ${id} not found`);
    missions.splice(index, 1);
  },

  async listAchievements() {
    await mockLatency();
    return [...achievements];
  },

  async createAchievement(input) {
    await mockLatency();
    if (achievements.some((a) => a.id === input.id)) throw new Error(`An achievement with id "${input.id}" already exists`);
    const now = new Date().toISOString();
    const achievement: AchievementDefinition = { ...input, active: true, createdAt: now, updatedAt: now };
    achievements.push(achievement);
    return achievement;
  },

  async updateAchievement(id, patch) {
    await mockLatency();
    const index = achievements.findIndex((a) => a.id === id);
    if (index === -1) throw new Error(`Achievement ${id} not found`);
    achievements[index] = { ...achievements[index], ...patch, updatedAt: new Date().toISOString() };
    return achievements[index];
  },

  async deleteAchievement(id) {
    await mockLatency();
    const index = achievements.findIndex((a) => a.id === id);
    if (index === -1) throw new Error(`Achievement ${id} not found`);
    achievements.splice(index, 1);
  },

  async getDailyBonusSettings() {
    await mockLatency();
    return { ...dailyBonus };
  },

  async updateDailyBonusSettings(patch) {
    await mockLatency();
    Object.assign(dailyBonus, patch, { updatedAt: new Date().toISOString() });
    return { ...dailyBonus };
  },

  // Progress requires querying round history across 4 separate mock
  // repositories (crash/crossing/slots/game-round), each of which keeps
  // its own private in-memory store not designed to be queried this way.
  // Rather than partially fake it (misleading — looks like it works but
  // never actually reflects real activity), this honestly reports zero
  // progress everywhere in mock mode. Not exercised in production, which
  // runs DATA_SOURCE=supabase — see supabaseRewardsRepository.ts for the
  // real implementation.
  async getProgress() {
    await mockLatency();
    return {
      missions: missions
        .filter((m) => m.active)
        .map((m) => ({ id: m.id, progress: 0, target: m.target, rewardCoins: m.rewardCoins, claimed: false, eligible: false })),
      achievements: achievements
        .filter((a) => a.active)
        .map((a) => ({ id: a.id, progress: 0, target: a.target, rewardCoins: a.rewardCoins, claimed: false, eligible: false })),
      dailyBonus: { id: "default", progress: 0, target: dailyBonus.requiredRounds, rewardCoins: dailyBonus.rewardCoins, claimed: false, eligible: false },
    };
  },

  async claim() {
    await mockLatency();
    throw new Error("Reward claiming isn't supported in mock mode yet — set DATA_SOURCE=supabase to test this.");
  },
};
