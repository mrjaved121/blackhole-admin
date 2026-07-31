import { getAuditLogRepository } from "@/lib/repositories";
import type { AdminUser } from "@/lib/types";

/**
 * Records an admin action to the audit log. Best-effort — a logging
 * failure never blocks or fails the mutation it's recording, same
 * "ignored, non-fatal" convention as e.g. the settings routes' Games
 * catalog RTP sync. Call this *after* the actual mutation succeeds.
 */
export async function logAdminAction(
  admin: AdminUser,
  action: string,
  targetType: string,
  targetId?: string,
  detail?: Record<string, unknown>,
): Promise<void> {
  try {
    await getAuditLogRepository().record({ admin, action, targetType, targetId, detail });
  } catch {
    // Ignored — see doc comment above.
  }
}
