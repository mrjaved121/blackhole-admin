"use client";

import { useState } from "react";
import { useApi } from "@/lib/hooks/useApi";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/ui/Pagination";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogEntry, Paginated } from "@/lib/types";

const PAGE_SIZE = 20;

const TARGET_TYPES = [
  { value: "", label: "All targets" },
  { value: "player", label: "Player" },
  { value: "crash_settings", label: "Crash settings" },
  { value: "crossing_settings", label: "Crossing settings" },
  { value: "wheel_settings", label: "Wheel settings" },
  { value: "scratch_settings", label: "Scratch settings" },
  { value: "slot_settings", label: "Slots settings" },
  { value: "platform_settings", label: "Platform settings" },
  { value: "admin_profile", label: "Admin accounts" },
] as const;

export default function AuditLogPage() {
  const [targetType, setTargetType] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams();
  if (targetType) params.set("targetType", targetType);
  params.set("page", String(page));
  params.set("pageSize", String(PAGE_SIZE));

  const { data, isLoading } = useApi<Paginated<AuditLogEntry>>(`/api/audit-log?${params.toString()}`);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Audit Log</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Who changed what, when — player status/balance changes, game settings, and admin account changes.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={targetType}
          onChange={(e) => {
            setTargetType(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-line bg-surface-raised px-3 text-sm text-ink outline-none focus:border-accent"
        >
          {TARGET_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-page/60 text-left text-xs text-ink-muted">
                <th className="px-4 py-3 font-medium">Admin</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Detail</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {isLoading || !data ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="px-4 py-3" colSpan={5}>
                      <Skeleton className="h-6" />
                    </td>
                  </tr>
                ))
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    No admin activity recorded yet.
                  </td>
                </tr>
              ) : (
                data.items.map((entry) => (
                  <tr key={entry.id} className="border-b border-line last:border-0 hover:bg-page/60">
                    <td className="px-4 py-3">
                      <p className="text-ink">{entry.adminName}</p>
                      <p className="text-xs text-ink-muted">{entry.adminEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">{entry.action}</td>
                    <td className="px-4 py-3 text-ink-secondary">
                      {entry.targetType}
                      {entry.targetId ? <span className="text-ink-muted"> · {entry.targetId}</span> : null}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-xs text-ink-muted" title={JSON.stringify(entry.detail)}>
                      {entry.detail ? JSON.stringify(entry.detail) : "—"}
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">{formatDateTime(entry.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-4">
          <Pagination page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
        </div>
      </Card>
    </div>
  );
}
