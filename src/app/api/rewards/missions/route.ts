import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getRewardsRepository } from "@/lib/repositories";
import { MISSION_PERIODS, REWARD_METRICS } from "@/lib/rewards/constants";
import type { MissionPeriod, NewMissionInput, RewardMetric } from "@/lib/types";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const missions = await getRewardsRepository().listMissions();
  return NextResponse.json({ missions });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const metric = REWARD_METRICS.includes(body?.metric) ? (body.metric as RewardMetric) : undefined;
  const target = Number(body?.target);
  const rewardCoins = Number(body?.rewardCoins);
  const period = MISSION_PERIODS.includes(body?.period) ? (body.period as MissionPeriod) : undefined;

  if (!/^[a-z0-9_]+$/.test(id)) {
    return NextResponse.json({ error: "id must be lowercase letters, digits, and underscores only." }, { status: 400 });
  }
  if (!title) return NextResponse.json({ error: "title is required." }, { status: 400 });
  if (!metric) return NextResponse.json({ error: "A valid metric is required." }, { status: 400 });
  if (!Number.isInteger(target) || target <= 0) {
    return NextResponse.json({ error: "target must be a positive whole number." }, { status: 400 });
  }
  if (!Number.isInteger(rewardCoins) || rewardCoins <= 0) {
    return NextResponse.json({ error: "rewardCoins must be a positive whole number." }, { status: 400 });
  }
  if (!period) return NextResponse.json({ error: "period must be 'daily' or 'weekly'." }, { status: 400 });

  const input: NewMissionInput = { id, title, metric, target, rewardCoins, period };
  try {
    const mission = await getRewardsRepository().createMission(input);
    void logAdminAction(auth, "mission.created", "mission_definition", id, input);
    return NextResponse.json({ mission }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create mission.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
