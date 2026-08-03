import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Re-reads the player row fresh on every attempt and applies
 * `computeUpdate` against it, retrying if a concurrent request changed the
 * account's row in between the read and the write.
 *
 * Fixes a systemic bug: every balance mutation across this codebase (bet,
 * collect, spin, claim, admin adjust, ...) used to read a balance, compute
 * a new value, and write it back unconditionally. That's a classic
 * read-modify-write race — two concurrent requests on the same account can
 * both read the same starting balance, both compute their own "correct"
 * new balance, and the second write silently clobbers the first, so one
 * side's deduction (or credit) never actually lands even though both
 * requests report success. Confirmed live: three concurrent 8,991-credit
 * Multiplier Climb bets against a single account only debited once, and
 * the other two rode as fully valid, independently payable rounds.
 *
 * `computeUpdate(freshPlayerRow)` returns `{ patch, guardColumn }` — `patch`
 * must include the new value for `guardColumn` itself (plus whatever else
 * this call also wants to write in the same statement, e.g. total_wagered)
 * — and should throw for any business-rule violation (insufficient
 * balance, etc.); that throw propagates out of this function immediately,
 * no retry. The write is guarded with `.eq(guardColumn, <value just
 * read>)`: if a concurrent request already changed that column, zero rows
 * match, and this function re-reads the real current state and retries
 * `computeUpdate` against it instead of trusting the stale value.
 */
export async function updatePlayerAtomic(
  supabase: SupabaseClient,
  playerId: string,
  computeUpdate: (freshPlayer: Record<string, unknown>) => { patch: Record<string, unknown>; guardColumn: string },
  maxAttempts = 8,
): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { data: fresh, error: freshError } = await supabase
      .from("players")
      .select("*")
      .eq("id", playerId)
      .single();
    if (freshError) throw new Error(`Supabase updatePlayerAtomic read failed: ${freshError.message}`);

    const { patch, guardColumn } = computeUpdate(fresh as Record<string, unknown>);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- patch shape varies per call site; supabase-js's generic table typing can't express "arbitrary partial update" without a matching Database type.
    const { data, error } = await (supabase.from("players").update(patch as any) as any)
      .eq("id", playerId)
      .eq(guardColumn, (fresh as Record<string, unknown>)[guardColumn])
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`Supabase updatePlayerAtomic write failed: ${error.message}`);
    if (data) return data as Record<string, unknown>;
    // Lost the race to a concurrent update on this same account — loop and retry against the new state.
  }
  throw new Error("Too many concurrent requests on this account — please try again");
}
