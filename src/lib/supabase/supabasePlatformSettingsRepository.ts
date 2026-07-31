import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { PlatformSettingsRepository } from "@/lib/repositories/types";
import type { PlatformSettings } from "@/lib/types";

const SETTINGS_ROW_ID = "default";

interface PlatformSettingsRow {
  id: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  updated_at: string;
}

function toDomain(row: PlatformSettingsRow): PlatformSettings {
  return {
    maintenanceMode: row.maintenance_mode,
    maintenanceMessage: row.maintenance_message,
    updatedAt: row.updated_at,
  };
}

export const supabasePlatformSettingsRepository: PlatformSettingsRepository = {
  async get() {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("platform_settings")
      .select("*")
      .eq("id", SETTINGS_ROW_ID)
      .single();
    if (error) throw new Error(`Supabase platformSettings.get failed: ${error.message}`);
    return toDomain(data as PlatformSettingsRow);
  },

  async update(patch) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("platform_settings")
      .update({
        ...(patch.maintenanceMode !== undefined && { maintenance_mode: patch.maintenanceMode }),
        ...(patch.maintenanceMessage !== undefined && { maintenance_message: patch.maintenanceMessage }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", SETTINGS_ROW_ID)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase platformSettings.update failed: ${error.message}`);
    return toDomain(data as PlatformSettingsRow);
  },
};
