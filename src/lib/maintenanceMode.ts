import { getPlatformSettingsRepository } from "@/lib/repositories";

/**
 * Thrown by assertNotInMaintenance() — publicApiCors's corsError maps this
 * to a 503 with `code: "MAINTENANCE_MODE"`, the same "typed error -> typed
 * HTTP response" convention as PlayerAuthError.
 */
export class MaintenanceModeError extends Error {
  readonly code = "MAINTENANCE_MODE";

  constructor(message: string) {
    super(message);
    this.name = "MaintenanceModeError";
  }
}

/**
 * Platform-wide kill switch check — call at the very top of every route
 * that starts new play (a bet/spin), before parsing the request body or
 * touching any balance/round logic. Deliberately narrower than "block
 * everything": routes that resolve an *already-placed* bet (collect,
 * cashout, state polling) are never gated here, so a kill switch flipped
 * mid-round doesn't strand a player's in-flight bet — it only stops new
 * activity from starting. See src/app/dashboard/platform for the admin
 * toggle and supabase/schema.sql's platform_settings doc comment.
 */
export async function assertNotInMaintenance(): Promise<void> {
  const settings = await getPlatformSettingsRepository().get();
  if (settings.maintenanceMode) {
    throw new MaintenanceModeError(settings.maintenanceMessage);
  }
}
