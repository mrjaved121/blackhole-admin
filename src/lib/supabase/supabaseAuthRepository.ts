import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { AdminUser } from "@/lib/types";
import type { AuthRepository } from "@/lib/repositories/types";

export const supabaseAuthRepository: AuthRepository = {
  async signIn(email: string, password: string): Promise<AdminUser | null> {
    // A dedicated, throwaway client for the credential check —
    // `signInWithPassword` mutates whatever client instance it's called on
    // to hold that user's session from then on. Calling it on the shared
    // `getSupabaseServerClient()` singleton (used by every repository for
    // service-role, RLS-bypassing queries) would silently downgrade that
    // shared client to the signed-in admin's own (RLS-blocked, since every
    // table has zero policies) session for the rest of the server
    // process's life — breaking every other repository's database access
    // until restart. This client is used once, for this call, and discarded.
    const authClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error || !data.user) return null;

    const supabase = getSupabaseServerClient();
    const { data: profile } = await supabase
      .from("admin_profiles")
      .select("name, role")
      .eq("user_id", data.user.id)
      .maybeSingle();

    if (!profile) {
      // Signed in via Supabase Auth but not provisioned as an admin.
      return null;
    }

    return {
      id: data.user.id,
      email: data.user.email ?? email,
      name: profile.name as string,
      role: profile.role as AdminUser["role"],
    };
  },
};
