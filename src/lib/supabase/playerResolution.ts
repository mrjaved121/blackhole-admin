import type { SupabaseClient } from "@supabase/supabase-js";
import { STARTING_BALANCE } from "@/lib/crash/engine";

/**
 * Shared by every game's Supabase repository (crash, slots, ...) — one
 * `players` row per guest device / account, holding each game's own
 * balance column (`credit_balance` for Multiplier Climb, `slot_balance`
 * for the slot machine, ...) so admin sees one player with all their
 * activity rather than a disconnected row per game.
 */
export interface PlayerRow {
  id: string;
  status: "active" | "suspended" | "banned";
  credit_balance: number;
  slot_balance: number;
  slot_free_spins_remaining: number;
  slot_loss_streak: number;
  slot_jackpot_pot: number;
  total_wagered: number;
  games_played: number;
  display_name: string;
  phone: string | null;
}

/**
 * Thrown by resolvePlayer() when a request can't be attributed to a
 * signed-in, active account with a phone number on file. See
 * publicApiCors's corsError, which maps `code` to the right HTTP status
 * (401 for AUTH_REQUIRED, 403 for everything else) for every player-facing
 * route — all of them funnel through resolvePlayer, so this is the single
 * enforcement point for "every user must sign up, provide a phone number,
 * and not be suspended/banned by admin." The phone number itself is
 * self-reported at sign-up (see blackhole_app's login_screen.dart), not
 * SMS-verified — there's no SMS provider connected to this project.
 */
export class PlayerAuthError extends Error {
  constructor(
    public readonly code: "AUTH_REQUIRED" | "PHONE_REQUIRED" | "ACCOUNT_SUSPENDED" | "ACCOUNT_BANNED",
    message: string,
  ) {
    super(message);
    this.name = "PlayerAuthError";
  }
}

/**
 * Ensures a canonical player row exists for `userId`, adopting the given
 * device's guest row (and its balances) the first time this account links
 * — see CrashRepository.linkAccount's doc comment. Also keeps `phone` in
 * sync with the auth account's metadata on every resolve.
 */
export async function findOrCreateAccountPlayer(
  supabase: SupabaseClient,
  params: { userId: string; email: string; displayName?: string; guestId?: string; phone?: string | null },
): Promise<PlayerRow> {
  const { userId, email, displayName, guestId, phone = null } = params;
  const { data: existing, error: findError } = await supabase
    .from("players")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (findError) throw new Error(`Supabase resolvePlayer.account lookup failed: ${findError.message}`);
  if (existing) {
    const row = existing as PlayerRow;
    if (row.phone === phone) return row;
    const { data, error } = await supabase
      .from("players")
      .update({ phone })
      .eq("id", row.id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase resolvePlayer.account phone sync failed: ${error.message}`);
    return data as PlayerRow;
  }

  if (guestId) {
    const { data: guestRow, error: guestError } = await supabase
      .from("players")
      .select("*")
      .eq("guest_id", guestId)
      .maybeSingle();
    if (guestError) {
      throw new Error(`Supabase resolvePlayer.account guest lookup failed: ${guestError.message}`);
    }
    if (guestRow) {
      const { data, error } = await supabase
        .from("players")
        .update({ user_id: userId, email, display_name: displayName ?? guestRow.display_name, phone })
        .eq("id", guestRow.id)
        .select("*")
        .single();
      if (error) throw new Error(`Supabase resolvePlayer.account promote failed: ${error.message}`);
      return data as PlayerRow;
    }
  }

  const { data, error } = await supabase
    .from("players")
    .insert({
      display_name: displayName ?? email.split("@")[0],
      email,
      user_id: userId,
      credit_balance: STARTING_BALANCE,
      phone,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Supabase resolvePlayer.account create failed: ${error.message}`);
  return data as PlayerRow;
}

/**
 * Resolves which player row a request acts on. Every user must sign up and
 * log in with a phone number on file — guest play was removed. Requires a
 * valid `accessToken` (verified here via Supabase itself — never trusted
 * from the client beyond the token) whose account has a non-empty `phone`
 * in its user_metadata, read fresh off the just-verified auth record (not
 * the players row's mirrored copy, which shouldn't be what a security
 * check depends on). Throws PlayerAuthError otherwise — see
 * publicApiCors.corsError for how that becomes a 401/403.
 */
export async function resolvePlayer(
  supabase: SupabaseClient,
  guestId: string,
  accessToken?: string,
): Promise<PlayerRow> {
  if (!accessToken) {
    throw new PlayerAuthError("AUTH_REQUIRED", "Sign in required");
  }
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user?.email) {
    throw new PlayerAuthError("AUTH_REQUIRED", "Sign in required");
  }
  const phone = (data.user.user_metadata?.phone as string | undefined)?.trim() || null;
  const player = await findOrCreateAccountPlayer(supabase, {
    userId: data.user.id,
    email: data.user.email,
    displayName: (data.user.user_metadata?.full_name as string | undefined) ?? undefined,
    guestId,
    phone,
  });
  if (player.status === "banned") {
    throw new PlayerAuthError("ACCOUNT_BANNED", "This account has been banned");
  }
  if (player.status === "suspended") {
    throw new PlayerAuthError("ACCOUNT_SUSPENDED", "This account has been suspended");
  }
  if (!phone) {
    throw new PlayerAuthError("PHONE_REQUIRED", "Phone number required");
  }
  return player;
}
