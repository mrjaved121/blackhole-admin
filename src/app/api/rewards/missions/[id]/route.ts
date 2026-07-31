import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getRewardsRepository } from "@/lib/repositories";
import { MISSION_PERIODS, REWARD_METRICS } from "@/lib/rewards/constants";
import type { MissionPeriod, RewardMetric } from "@/lib/types";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const patch: {
    title?: string;
    metric?: RewardMetric;
    target?: number;
    rewardCoins?: number;
    period?: MissionPeriod;
    active?: boolean;
  } = {};
  if (typeof body?.title === "string" && body.title.trim()) patch.title = body.title.trim();
  if (REWARD_METRICS.includes(body?.metric)) patch.metric = body.metric as RewardMetric;
  if (typeof body?.target === "number" && Number.isInteger(body.target) && body.target > 0) patch.target = body.target;
  if (typeof body?.rewardCoins === "number" && Number.isInteger(body.rewardCoins) && body.rewardCoins > 0) {
    patch.rewardCoins = body.rewardCoins;
  }
  if (MISSION_PERIODS.includes(body?.period)) patch.period = body.period as MissionPeriod;
  if (typeof body?.active === "boolean") patch.active = body.active;

  try {
    const mission = await getRewardsRepository().updateMission(id, patch);
    void logAdminAction(auth, "mission.updated", "mission_definition", id, { patch });
    return NextResponse.json({ mission });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update mission.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  try {
    await getRewardsRepository().deleteMission(id);
    void logAdminAction(auth, "mission.deleted", "mission_definition", id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete mission.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
