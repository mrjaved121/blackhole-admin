import { randomUUID } from "crypto";
import { mockLatency } from "@/lib/mock/delay";
import type { AuditLogRepository } from "@/lib/repositories/types";
import type { AuditLogEntry } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer.
const entries: AuditLogEntry[] = [];

export const mockAuditLogRepository: AuditLogRepository = {
  async list({ targetType, action, page, pageSize }) {
    await mockLatency();
    let filtered = entries;
    if (targetType) filtered = filtered.filter((e) => e.targetType === targetType);
    if (action) filtered = filtered.filter((e) => e.action === action);
    filtered = [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    return { items: filtered.slice(start, start + pageSize), total };
  },

  async record({ admin, action, targetType, targetId, detail }) {
    await mockLatency();
    entries.unshift({
      id: randomUUID(),
      adminId: admin.id,
      adminName: admin.name,
      adminEmail: admin.email,
      action,
      targetType,
      targetId: targetId ?? null,
      detail: detail ?? null,
      createdAt: new Date().toISOString(),
    });
  },
};
