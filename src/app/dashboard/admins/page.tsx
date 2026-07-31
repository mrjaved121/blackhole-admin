"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useApi } from "@/lib/hooks/useApi";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { AddAdminModal, type NewAdminInput } from "@/components/admins/AddAdminModal";
import { formatDateTime } from "@/lib/utils";
import type { AdminAccountEntry, AdminRole } from "@/lib/types";

const ROLES: AdminRole[] = ["superadmin", "admin", "analyst"];

export default function AdminsPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const { data, isLoading, error } = useApi<{ admins: AdminAccountEntry[] }>(`/api/admins?_r=${refreshKey}`);

  function refresh() {
    setRefreshKey((k) => k + 1);
  }

  async function handleInvite(input: NewAdminInput) {
    const res = await fetch("/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error ?? "Request failed.");
    setAddModalOpen(false);
    refresh();
  }

  async function handleRoleChange(userId: string, role: AdminRole) {
    setRowError(null);
    setBusyUserId(userId);
    try {
      const res = await fetch(`/api/admins/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Request failed.");
      refresh();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemove(admin: AdminAccountEntry) {
    if (!window.confirm(`Remove admin access for ${admin.email}? Their sign-in will stop working immediately.`)) {
      return;
    }
    setRowError(null);
    setBusyUserId(admin.userId);
    try {
      const res = await fetch(`/api/admins/${admin.userId}`, { method: "DELETE" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Request failed.");
      refresh();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Admins</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage who can sign into this dashboard. Superadmin-only — provisioning used to require a manual SQL
            insert in the Supabase editor; this replaces that.
          </p>
        </div>
        <Button onClick={() => setAddModalOpen(true)}>
          <Plus className="size-4" /> Invite admin
        </Button>
      </div>

      {error && (
        <Card className="border-critical/40 px-4 py-3 text-sm text-critical">
          {error}
          {error === "Only superadmins can manage admin accounts." && (
            <span className="mt-1 block text-xs text-ink-muted">
              Your account isn&apos;t a superadmin — ask one to make this change, or manage admins from a superadmin
              account instead.
            </span>
          )}
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-page/60 text-left text-xs text-ink-muted">
                <th className="px-4 py-3 font-medium">Admin</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Provisioned</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading || !data ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="px-4 py-3" colSpan={4}>
                      <Skeleton className="h-6" />
                    </td>
                  </tr>
                ))
              ) : data.admins.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-ink-muted">
                    No admins found.
                  </td>
                </tr>
              ) : (
                data.admins.map((admin) => (
                  <tr key={admin.userId} className="border-b border-line last:border-0 hover:bg-page/60">
                    <td className="px-4 py-3">
                      <p className="text-ink">{admin.name}</p>
                      <p className="text-xs text-ink-muted">{admin.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={admin.role}
                        disabled={busyUserId === admin.userId}
                        onChange={(e) => handleRoleChange(admin.userId, e.target.value as AdminRole)}
                        className="h-8 rounded-lg border border-line bg-surface-raised px-2 text-sm text-ink outline-none focus:border-accent capitalize"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r} className="capitalize">
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">
                      {admin.createdAt ? formatDateTime(admin.createdAt) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyUserId === admin.userId}
                        onClick={() => handleRemove(admin)}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {rowError && <p className="px-4 pb-4 text-sm text-critical">{rowError}</p>}
      </Card>

      <AddAdminModal open={addModalOpen} onClose={() => setAddModalOpen(false)} onSubmit={handleInvite} />
    </div>
  );
}
