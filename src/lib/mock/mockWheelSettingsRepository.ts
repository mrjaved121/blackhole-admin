import {
  DEFAULT_WHEEL_MAX_BET,
  DEFAULT_WHEEL_MIN_BET,
  DEFAULT_WHEEL_RTP,
  validateWheelSettingsPatch,
} from "@/lib/games/wheel";
import { mockLatency } from "@/lib/mock/delay";
import type { WheelSettingsRepository } from "@/lib/repositories/types";
import type { WheelSettings } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer (see mockCrashSettingsRepository.ts).
const settings: WheelSettings = {
  rtp: DEFAULT_WHEEL_RTP,
  minBet: DEFAULT_WHEEL_MIN_BET,
  maxBet: DEFAULT_WHEEL_MAX_BET,
  updatedAt: new Date().toISOString(),
};

export const mockWheelSettingsRepository: WheelSettingsRepository = {
  async get() {
    await mockLatency();
    return { ...settings };
  },

  async update(patch) {
    await mockLatency();
    validateWheelSettingsPatch(patch);
    const next: WheelSettings = { ...settings, ...patch, updatedAt: new Date().toISOString() };
    if (next.minBet >= next.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }
    Object.assign(settings, next);
    return { ...settings };
  },
};
