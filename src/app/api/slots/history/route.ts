import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { corsError, corsJson, corsPreflight, extractBearerToken } from "@/lib/http/publicApiCors";
import { getSlotsRepository } from "@/lib/repositories";

export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Dual-purpose, same convention as /api/games/[id]/history: a `guestId`
 * query param serves the mobile app's own player-facing spin history —
 * public, CORS-enabled, resolved via the same slot_balance economy's
 * player row used by /api/slots/balance. A `playerId` param instead serves
 * an admin drill-down into any specific player's history and requires an
 * admin session.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 20);

  try {
    const guestId = searchParams.get("guestId");
    if (guestId) {
      const accessToken = extractBearerToken(request);
      const { playerId } = await getSlotsRepository().getOrCreatePlayerState({ guestId, accessToken });
      const history = await getSlotsRepository().getHistory(playerId, { page, pageSize });
      return corsJson(history);
    }

    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;
    const playerId = searchParams.get("playerId");
    if (!playerId) return corsError(new Error("guestId or playerId is required"), 400);

    const history = await getSlotsRepository().getHistory(playerId, { page, pageSize });
    return corsJson(history);
  } catch (error) {
    return corsError(error, 500);
  }
}
