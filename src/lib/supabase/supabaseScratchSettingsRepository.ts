import { validateScratchSettingsPatch } from "@/lib/games/scratch";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { ScratchSettingsRepository } from "@/lib/repositories/types";
import type { ScratchSettings } from "@/lib/types";

const SETTINGS_ROW_ID = "default";

interface ScratchSettingsRow {
  id: string;
  rtp: number;
  min_bet: number;
  max_bet: number;
  updated_at: string;
}

function toDomain(row: ScratchSettingsRow): ScratchSettings {
  return {
    rtp: Number(row.rtp),
    minBet: Number(row.min_bet),
    maxBet: Number(row.max_bet),
    updatedAt: row.updated_at,
  };
}

export const supabaseScratchSettingsRepository: ScratchSettingsRepository = {
  async get() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("scratch_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (error) throw new Error(`Supabase scratchSettings.get failed: ${error.message}`);
    return toDomain(data as ScratchSettingsRow);
  },

  async update(patch) {
    validateScratchSettingsPatch(patch);
    const supabase = getSupabaseServerClient();

    const { data: current, error: readError } = await supabase
      .from("scratch_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (readError) throw new Error(`Supabase scratchSettings.update lookup failed: ${readError.message}`);
    const merged = { ...toDomain(current as ScratchSettingsRow), ...patch };
    if (merged.minBet >= merged.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }

    const { data, error } = await supabase
      .from("scratch_settings")
      .update({
        rtp: merged.rtp,
        min_bet: merged.minBet,
        max_bet: merged.maxBet,
        updated_at: new Date().toISOString(),
      })
      .eq("id", SETTINGS_ROW_ID)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase scratchSettings.update failed: ${error.message}`);
    return toDomain(data as ScratchSettingsRow);
  },
};
