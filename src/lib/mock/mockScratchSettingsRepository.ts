import {
  DEFAULT_SCRATCH_MAX_BET,
  DEFAULT_SCRATCH_MIN_BET,
  DEFAULT_SCRATCH_RTP,
  validateScratchSettingsPatch,
} from "@/lib/games/scratch";
import { mockLatency } from "@/lib/mock/delay";
import type { ScratchSettingsRepository } from "@/lib/repositories/types";
import type { ScratchSettings } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer (see mockCrashSettingsRepository.ts).
const settings: ScratchSettings = {
  rtp: DEFAULT_SCRATCH_RTP,
  minBet: DEFAULT_SCRATCH_MIN_BET,
  maxBet: DEFAULT_SCRATCH_MAX_BET,
  updatedAt: new Date().toISOString(),
};

export const mockScratchSettingsRepository: ScratchSettingsRepository = {
  async get() {
    await mockLatency();
    return { ...settings };
  },

  async update(patch) {
    await mockLatency();
    validateScratchSettingsPatch(patch);
    const next: ScratchSettings = { ...settings, ...patch, updatedAt: new Date().toISOString() };
    if (next.minBet >= next.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }
    Object.assign(settings, next);
    return { ...settings };
  },
};
