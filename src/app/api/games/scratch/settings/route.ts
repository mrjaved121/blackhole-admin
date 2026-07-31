import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getGamesRepository, getScratchSettingsRepository } from "@/lib/repositories";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const settings = await getScratchSettingsRepository().get();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const patch: { rtp?: number; minBet?: number; maxBet?: number } = {};
  if (typeof body?.rtp === "number") patch.rtp = body.rtp;
  if (typeof body?.minBet === "number") patch.minBet = body.minBet;
  if (typeof body?.maxBet === "number") patch.maxBet = body.maxBet;

  try {
    const settings = await getScratchSettingsRepository().update(patch);

    void logAdminAction(auth, "game_settings.updated", "scratch_settings", "default", { patch });

    // Best-effort: keep the Games catalog's displayed RTP in sync — same
    // pattern as crash/crossing's settings routes. Never fatal.
    if (patch.rtp !== undefined) {
      try {
        const games = await getGamesRepository().list();
        const scratchGame = games.find((g) => g.appEntryPoint === "scratch");
        if (scratchGame) await getGamesRepository().update(scratchGame.id, { rtp: settings.rtp });
      } catch {
        // Ignored — see comment above.
      }
    }

    return NextResponse.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update settings.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
