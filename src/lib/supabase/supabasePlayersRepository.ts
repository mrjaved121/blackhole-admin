import { updatePlayerAtomic } from "@/lib/supabase/atomicBalance";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import { mapPlayerRow } from "@/lib/supabase/mappers";
import type { PlayersListParams, PlayersRepository } from "@/lib/repositories/types";

export const supabasePlayersRepository: PlayersRepository = {
  async list({ search, status, page, pageSize }: PlayersListParams) {
    const supabase = getSupabaseServerClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("players")
      .select("*", { count: "exact" })
      .order("last_active_at", { ascending: false })
      .range(from, to);

    if (status) query = query.eq("status", status);
    if (search && search.trim()) {
      // `id` is a uuid column — ilike has no uuid overload (Postgres would
      // reject the whole query with "operator does not exist: uuid ~~*
      // unknown"), so it only participates via exact match, and only when
      // `search` looks like a uuid. See supabaseTransactionsRepository.list
      // for the same fix applied to a uuid id column.
      const q = search.trim();
      const looksLikeUuid = /^[0-9a-f-]{8,36}$/i.test(q);
      const clauses = [`display_name.ilike.%${q}%`, `email.ilike.%${q}%`];
      if (looksLikeUuid) clauses.push(`id.eq.${q}`);
      query = query.or(clauses.join(","));
    }

    const { data, error, count } = await query;
    if (error) throw new Error(`Supabase players.list failed: ${error.message}`);
    return { items: (data ?? []).map(mapPlayerRow), total: count ?? 0 };
  },

  async getById(id: string) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase.from("players").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Supabase players.getById failed: ${error.message}`);
    return data ? mapPlayerRow(data) : null;
  },

  async create({ displayName, email, country, creditBalance }) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("players")
      .insert({
        display_name: displayName,
        email,
        country: country ?? "Unknown",
        credit_balance: creditBalance ?? 0,
      })
      .select("*")
      .single();
    if (error) {
      // 23505 = unique_violation — the players.email column has a unique
      // constraint (see supabase/schema.sql). Surface it as a plain,
      // client-safe message instead of the raw Postgres error.
      if (error.code === "23505") throw new Error(`A player with email ${email} already exists`);
      throw new Error(`Supabase players.create failed: ${error.message}`);
    }
    return mapPlayerRow(data);
  },

  async updateStatus(id: string, status) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("players")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(`Supabase players.updateStatus failed: ${error.message}`);
    return mapPlayerRow(data);
  },

  async adjustBalance(id: string, { amount, note }) {
    const supabase = getSupabaseServerClient();
    const { data: existing, error: findError } = await supabase
      .from("players")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (findError) throw new Error(`Supabase players.adjustBalance lookup failed: ${findError.message}`);
    if (!existing) throw new Error(`Player ${id} not found`);

    // Atomic — see updatePlayerAtomic's doc comment. An admin adjustment
    // racing a player's own concurrent bet/collect on the same account
    // would otherwise silently lose one side's change.
    const data = await updatePlayerAtomic(supabase, id, (fresh) => ({
      patch: { credit_balance: Math.max(0, Number(fresh.credit_balance) + amount) },
      guardColumn: "credit_balance",
    }));

    const { error: txnError } = await supabase
      .from("transactions")
      .insert({ player_id: id, type: "bonus", status: "completed", amount, note: note ?? null });
    if (txnError) throw new Error(`Supabase players.adjustBalance transaction insert failed: ${txnError.message}`);

    return mapPlayerRow(data);
  },
};
