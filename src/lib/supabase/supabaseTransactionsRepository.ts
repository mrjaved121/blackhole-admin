import { getSupabaseServerClient } from "@/lib/supabase/client";
import { mapTransactionRow } from "@/lib/supabase/mappers";
import type {
  TransactionsListParams,
  TransactionsRepository,
} from "@/lib/repositories/types";

export const supabaseTransactionsRepository: TransactionsRepository = {
  async list({ search, type, status, from, to, page, pageSize }: TransactionsListParams) {
    const supabase = getSupabaseServerClient();
    const rangeFrom = (page - 1) * pageSize;
    const rangeTo = rangeFrom + pageSize - 1;

    let query = supabase
      .from("transactions")
      .select("*, players(display_name), games(name)", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(rangeFrom, rangeTo);

    if (type) query = query.eq("type", type);
    if (status) query = query.eq("status", status);
    if (from) query = query.gte("created_at", from);
    if (to) query = query.lte("created_at", to);
    if (search && search.trim()) {
      // Matches the mock repo's "player name, game name, or id" search (see
      // the Transactions page's search placeholder). PostgREST's `.or()`
      // can't reference embedded/joined tables (games.name, players.
      // display_name) directly, so player/game name matches are resolved
      // to id lists first, then combined with `id` into one flat-column
      // `.or()`. `id` is a uuid column — ilike has no uuid overload, so it
      // only participates via exact match, and only when `search` looks
      // like a uuid.
      const q = search.trim();
      const looksLikeUuid = /^[0-9a-f-]{8,36}$/i.test(q);
      const [{ data: matchedPlayers }, { data: matchedGames }] = await Promise.all([
        supabase.from("players").select("id").ilike("display_name", `%${q}%`),
        supabase.from("games").select("id").ilike("name", `%${q}%`),
      ]);
      const playerIds = (matchedPlayers ?? []).map((p) => p.id as string);
      const gameIds = (matchedGames ?? []).map((g) => g.id as string);

      const clauses: string[] = [];
      if (looksLikeUuid) clauses.push(`id.eq.${q}`);
      if (playerIds.length) clauses.push(`player_id.in.(${playerIds.join(",")})`);
      if (gameIds.length) clauses.push(`game_id.in.(${gameIds.join(",")})`);

      // Nothing matched at all — short-circuit to an empty page rather than
      // send PostgREST an empty `.or()` (which it rejects) or, worse, drop
      // the filter and return an unfiltered page.
      if (clauses.length === 0) return { items: [], total: 0 };
      query = query.or(clauses.join(","));
    }

    const { data, error, count } = await query;
    if (error) throw new Error(`Supabase transactions.list failed: ${error.message}`);
    return { items: (data ?? []).map(mapTransactionRow), total: count ?? 0 };
  },
};
