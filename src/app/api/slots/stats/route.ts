import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { getSlotsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Dual-purpose, same convention as /api/games/[id]/stats: a `guestId`
 * query param serves the mobile app's own player-facing stats — public,
 * CORS-enabled. A `playerId` param instead serves an admin drill-down into
 * any specific player and requires an admin session (unauthenticated
 * lookup-by-playerId would let anyone enumerate any player's gambling
 * history by guessing/iterating ids, same reasoning as before).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  try {
    const guestId = searchParams.get("guestId");
    if (guestId) {
      const accessToken = extractBearerToken(request);
      const { playerId } = await getSlotsRepository().getOrCreatePlayerState({ guestId, accessToken });
      const stats = await getSlotsRepository().getStats(playerId);
      return corsJson({ stats });
    }

    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;
    const playerId = searchParams.get("playerId");
    if (!playerId) return corsError(new Error("guestId or playerId is required"), 400);

    const stats = await getSlotsRepository().getStats(playerId);
    return corsJson({ stats });
  } catch (error) {
    return corsError(error, 500);
  }
}
