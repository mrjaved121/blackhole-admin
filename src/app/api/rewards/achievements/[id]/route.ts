import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getRewardsRepository } from "@/lib/repositories";
import { REWARD_METRICS } from "@/lib/rewards/constants";
import type { RewardMetric } from "@/lib/types";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const patch: {
    title?: string;
    description?: string;
    metric?: RewardMetric;
    target?: number;
    rewardCoins?: number;
    active?: boolean;
  } = {};
  if (typeof body?.title === "string" && body.title.trim()) patch.title = body.title.trim();
  if (typeof body?.description === "string" && body.description.trim()) patch.description = body.description.trim();
  if (REWARD_METRICS.includes(body?.metric)) patch.metric = body.metric as RewardMetric;
  if (typeof body?.target === "number" && Number.isInteger(body.target) && body.target > 0) patch.target = body.target;
  if (typeof body?.rewardCoins === "number" && Number.isInteger(body.rewardCoins) && body.rewardCoins >= 0) {
    patch.rewardCoins = body.rewardCoins;
  }
  if (typeof body?.active === "boolean") patch.active = body.active;

  try {
    const achievement = await getRewardsRepository().updateAchievement(id, patch);
    void logAdminAction(auth, "achievement.updated", "achievement_definition", id, { patch });
    return NextResponse.json({ achievement });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update achievement.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  try {
    await getRewardsRepository().deleteAchievement(id);
    void logAdminAction(auth, "achievement.deleted", "achievement_definition", id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete achievement.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
