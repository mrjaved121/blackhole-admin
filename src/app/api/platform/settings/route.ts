import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getPlatformSettingsRepository } from "@/lib/repositories";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const settings = await getPlatformSettingsRepository().get();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const patch: { maintenanceMode?: boolean; maintenanceMessage?: string } = {};
  if (typeof body?.maintenanceMode === "boolean") patch.maintenanceMode = body.maintenanceMode;
  if (typeof body?.maintenanceMessage === "string" && body.maintenanceMessage.trim()) {
    patch.maintenanceMessage = body.maintenanceMessage.trim();
  }

  try {
    const settings = await getPlatformSettingsRepository().update(patch);

    void logAdminAction(auth, "platform.maintenance_toggled", "platform_settings", "default", { patch });

    return NextResponse.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update settings.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
