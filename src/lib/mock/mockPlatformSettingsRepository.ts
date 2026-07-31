import { mockLatency } from "@/lib/mock/delay";
import type { PlatformSettingsRepository } from "@/lib/repositories/types";
import type { PlatformSettings } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer.
const settings: PlatformSettings = {
  maintenanceMode: false,
  maintenanceMessage: "The platform is temporarily down for maintenance. Please check back soon.",
  updatedAt: new Date().toISOString(),
};

export const mockPlatformSettingsRepository: PlatformSettingsRepository = {
  async get() {
    await mockLatency();
    return { ...settings };
  },

  async update(patch) {
    await mockLatency();
    Object.assign(settings, patch, { updatedAt: new Date().toISOString() });
    return { ...settings };
  },
};
