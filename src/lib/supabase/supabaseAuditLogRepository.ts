import { getSupabaseServerClient } from "@/lib/supabase/client";
import type { AuditLogRepository } from "@/lib/repositories/types";
import type { AuditLogEntry } from "@/lib/types";

interface AuditLogRow {
  id: string;
  admin_id: string | null;
  admin_name: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
}

function toDomain(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    adminId: row.admin_id,
    adminName: row.admin_name,
    adminEmail: row.admin_email,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    detail: row.detail,
    createdAt: row.created_at,
  };
}

export const supabaseAuditLogRepository: AuditLogRepository = {
  async list({ targetType, action, page, pageSize }) {
    const supabase = getSupabaseServerClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("admin_audit_log")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (targetType) query = query.eq("target_type", targetType);
    if (action) query = query.eq("action", action);

    const { data, error, count } = await query;
    if (error) throw new Error(`Supabase auditLog.list failed: ${error.message}`);
    return { items: (data ?? []).map(toDomain), total: count ?? 0 };
  },

  async record({ admin, action, targetType, targetId, detail }) {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("admin_audit_log").insert({
      admin_id: admin.id,
      admin_name: admin.name,
      admin_email: admin.email,
      action,
      target_type: targetType,
      target_id: targetId ?? null,
      detail: detail ?? null,
    });
    if (error) throw new Error(`Supabase auditLog.record failed: ${error.message}`);
  },
};
