import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getRewardsRepository } from "@/lib/repositories";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const settings = await getRewardsRepository().getDailyBonusSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const patch: { requiredRounds?: number; rewardCoins?: number; active?: boolean } = {};
  if (typeof body?.requiredRounds === "number" && Number.isInteger(body.requiredRounds) && body.requiredRounds > 0) {
    patch.requiredRounds = body.requiredRounds;
  }
  if (typeof body?.rewardCoins === "number" && Number.isInteger(body.rewardCoins) && body.rewardCoins > 0) {
    patch.rewardCoins = body.rewardCoins;
  }
  if (typeof body?.active === "boolean") patch.active = body.active;

  try {
    const settings = await getRewardsRepository().updateDailyBonusSettings(patch);
    void logAdminAction(auth, "daily_bonus.updated", "daily_bonus_settings", "default", { patch });
    return NextResponse.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update daily bonus settings.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
