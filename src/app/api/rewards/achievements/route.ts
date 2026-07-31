import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getRewardsRepository } from "@/lib/repositories";
import { REWARD_METRICS } from "@/lib/rewards/constants";
import type { NewAchievementInput, RewardMetric } from "@/lib/types";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const achievements = await getRewardsRepository().listAchievements();
  return NextResponse.json({ achievements });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const metric = REWARD_METRICS.includes(body?.metric) ? (body.metric as RewardMetric) : undefined;
  const target = Number(body?.target);
  const rewardCoins = Number(body?.rewardCoins ?? 0);

  if (!/^[a-z0-9_]+$/.test(id)) {
    return NextResponse.json({ error: "id must be lowercase letters, digits, and underscores only." }, { status: 400 });
  }
  if (!title) return NextResponse.json({ error: "title is required." }, { status: 400 });
  if (!description) return NextResponse.json({ error: "description is required." }, { status: 400 });
  if (!metric) return NextResponse.json({ error: "A valid metric is required." }, { status: 400 });
  if (!Number.isInteger(target) || target <= 0) {
    return NextResponse.json({ error: "target must be a positive whole number." }, { status: 400 });
  }
  if (!Number.isInteger(rewardCoins) || rewardCoins < 0) {
    return NextResponse.json({ error: "rewardCoins must be a non-negative whole number." }, { status: 400 });
  }

  const input: NewAchievementInput = { id, title, description, metric, target, rewardCoins };
  try {
    const achievement = await getRewardsRepository().createAchievement(input);
    void logAdminAction(auth, "achievement.created", "achievement_definition", id, input);
    return NextResponse.json({ achievement }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create achievement.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
