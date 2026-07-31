import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { AdminManagementRepository } from "@/lib/repositories/types";
import type { AdminAccountEntry, AdminRole } from "@/lib/types";

interface AdminProfileRow {
  user_id: string;
  name: string;
  role: AdminRole;
}

export const supabaseAdminManagementRepository: AdminManagementRepository = {
  async list() {
    const supabase = getSupabaseServerClient();
    const { data: profiles, error } = await supabase
      .from("admin_profiles")
      .select("user_id, name, role");
    if (error) throw new Error(`Supabase admins.list failed: ${error.message}`);

    // admin_profiles has no email column (it's Supabase Auth's own field) —
    // look each one up individually rather than auth.admin.listUsers(),
    // which paginates over every account on the platform (players included)
    // and would need multiple pages once there's real player traffic.
    const rows = (profiles ?? []) as AdminProfileRow[];
    const entries = await Promise.all(
      rows.map(async (row): Promise<AdminAccountEntry> => {
        const { data: userData } = await supabase.auth.admin.getUserById(row.user_id);
        return {
          userId: row.user_id,
          email: userData?.user?.email ?? "(unknown)",
          name: row.name,
          role: row.role,
          createdAt: userData?.user?.created_at ?? "",
        };
      }),
    );
    return entries.sort((a, b) => a.email.localeCompare(b.email));
  },

  async invite({ email, name, role, password }) {
    const supabase = getSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (userError) {
      if (userError.code === "email_exists") throw new Error(`An account with email ${email} already exists`);
      throw new Error(`Failed to create admin account: ${userError.message}`);
    }

    const { error: profileError } = await supabase
      .from("admin_profiles")
      .insert({ user_id: userData.user.id, name, role });
    if (profileError) {
      // Best-effort cleanup so a failed provision doesn't leave a stray
      // Auth user nobody can find via the Admins list (which only reads
      // admin_profiles). Not fatal if this second call also fails — the
      // orphaned Auth user is harmless (no admin_profiles row = no
      // dashboard access), just not self-cleaning.
      await supabase.auth.admin.deleteUser(userData.user.id).catch(() => {});
      throw new Error(`Failed to provision admin profile: ${profileError.message}`);
    }

    return { userId: userData.user.id, email, name, role, createdAt: userData.user.created_at };
  },

  async updateRole(userId, role) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("admin_profiles")
      .update({ role })
      .eq("user_id", userId)
      .select("user_id, name, role")
      .single();
    if (error) throw new Error(`Supabase admins.updateRole failed: ${error.message}`);

    const { data: userData } = await supabase.auth.admin.getUserById(userId);
    return {
      userId,
      email: userData?.user?.email ?? "(unknown)",
      name: (data as AdminProfileRow).name,
      role: (data as AdminProfileRow).role,
      createdAt: userData?.user?.created_at ?? "",
    };
  },

  async remove(userId) {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("admin_profiles").delete().eq("user_id", userId);
    if (error) throw new Error(`Supabase admins.remove failed: ${error.message}`);
  },
};
