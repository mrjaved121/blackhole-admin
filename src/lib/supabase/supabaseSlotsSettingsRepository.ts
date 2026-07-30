import { validateSlotsSettingsPatch } from "@/lib/games/slots";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { SlotsSettingsRepository } from "@/lib/repositories/types";
import type { SlotsSettings } from "@/lib/types";

const SETTINGS_ROW_ID = "default";

interface SlotsSettingsRow {
  id: string;
  rtp: number;
  min_bet: number;
  max_bet: number;
  updated_at: string;
}

function toDomain(row: SlotsSettingsRow): SlotsSettings {
  return {
    rtp: Number(row.rtp),
    minBet: Number(row.min_bet),
    maxBet: Number(row.max_bet),
    updatedAt: row.updated_at,
  };
}

export const supabaseSlotsSettingsRepository: SlotsSettingsRepository = {
  async get() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("slot_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (error) throw new Error(`Supabase slotsSettings.get failed: ${error.message}`);
    return toDomain(data as SlotsSettingsRow);
  },

  async update(patch) {
    validateSlotsSettingsPatch(patch);
    const supabase = getSupabaseServerClient();

    const { data: current, error: readError } = await supabase
      .from("slot_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (readError) throw new Error(`Supabase slotsSettings.update lookup failed: ${readError.message}`);
    const merged = { ...toDomain(current as SlotsSettingsRow), ...patch };
    if (merged.minBet >= merged.maxBet) {
      throw new Error("minBet must be less than maxBet");
    }

    const { data, error } = await supabase
      .from("slot_settings")
      .update({
        rtp: merged.rtp,
        min_bet: merged.minBet,
        max_bet: merged.maxBet,
        updated_at: new Date().toISOString(),
      })
      .eq("id", SETTINGS_ROW_ID)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase slotsSettings.update failed: ${error.message}`);
    return toDomain(data as SlotsSettingsRow);
  },
};
