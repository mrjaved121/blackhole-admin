import { validateWheelSettingsPatch } from "@/lib/games/wheel";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { WheelSettingsRepository } from "@/lib/repositories/types";
import type { WheelSettings } from "@/lib/types";

const SETTINGS_ROW_ID = "default";

interface WheelSettingsRow {
  id: string;
  rtp: number;
  min_bet: number;
  max_bet: number;
  updated_at: string;
}

function toDomain(row: WheelSettingsRow): WheelSettings {
  return {
    rtp: Number(row.rtp),
    minBet: Number(row.min_bet),
    maxBet: Number(row.max_bet),
    updatedAt: row.updated_at,
  };
}

export const supabaseWheelSettingsRepository: WheelSettingsRepository = {
  async get() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("wheel_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (error) throw new Error(`Supabase wheelSettings.get failed: ${error.message}`);
    return toDomain(data as WheelSettingsRow);
  },

  async update(patch) {
    validateWheelSettingsPatch(patch);
    const supabase = getSupabaseServerClient();

    const { data: current, error: readError } = await supabase
      .from("wheel_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (readError) throw new Error(`Supabase wheelSettings.update lookup failed: ${readError.message}`);
    const merged = { ...toDomain(current as WheelSettingsRow), ...patch };
    if (merged.minBet >= merged.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }

    const { data, error } = await supabase
      .from("wheel_settings")
      .update({
        rtp: merged.rtp,
        min_bet: merged.minBet,
        max_bet: merged.maxBet,
        updated_at: new Date().toISOString(),
      })
      .eq("id", SETTINGS_ROW_ID)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase wheelSettings.update failed: ${error.message}`);
    return toDomain(data as WheelSettingsRow);
  },
};
