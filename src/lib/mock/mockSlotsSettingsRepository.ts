import {
  DEFAULT_SLOTS_MAX_BET,
  DEFAULT_SLOTS_MIN_BET,
  DEFAULT_SLOTS_RTP,
} from "@/lib/games/slotsSettingsOptions";
import { validateSlotsSettingsPatch } from "@/lib/games/slots";
import { mockLatency } from "@/lib/mock/delay";
import type { SlotsSettingsRepository } from "@/lib/repositories/types";
import type { SlotsSettings } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer (see mockCrashSettingsRepository.ts).
const settings: SlotsSettings = {
  rtp: DEFAULT_SLOTS_RTP,
  minBet: DEFAULT_SLOTS_MIN_BET,
  maxBet: DEFAULT_SLOTS_MAX_BET,
  updatedAt: new Date().toISOString(),
};

export const mockSlotsSettingsRepository: SlotsSettingsRepository = {
  async get() {
    await mockLatency();
    return { ...settings };
  },

  async update(patch) {
    await mockLatency();
    validateSlotsSettingsPatch(patch);
    const next: SlotsSettings = { ...settings, ...patch, updatedAt: new Date().toISOString() };
    if (next.minBet >= next.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }
    Object.assign(settings, next);
    return { ...settings };
  },
};
