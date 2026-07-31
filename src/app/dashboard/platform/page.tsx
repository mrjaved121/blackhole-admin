"use client";

import { useState } from "react";
import { useApi } from "@/lib/hooks/useApi";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime } from "@/lib/utils";
import type { PlatformSettings } from "@/lib/types";

export default function PlatformControlsPage() {
  const { data, isLoading, error } = useApi<{ settings: PlatformSettings }>("/api/platform/settings");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Platform Controls</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          A platform-wide kill switch — pauses new bets/spins across all 5 games at once. Each game also has its
          own emergency stop under Games for voiding just that game's in-flight rounds.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Maintenance mode</CardTitle>
        </CardHeader>
        <CardBody>
          {error ? (
            <p className="text-sm text-critical">{error}</p>
          ) : isLoading || !data ? (
            <Skeleton className="h-32" />
          ) : (
            <MaintenanceForm initial={data.settings} />
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function MaintenanceForm({ initial }: { initial: PlatformSettings }) {
  const [maintenanceMode, setMaintenanceMode] = useState(initial.maintenanceMode);
  const [message, setMessage] = useState(initial.maintenanceMessage);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(initial.updatedAt);

  async function handleSave() {
    setError(null);
    if (!message.trim()) {
      setError("Maintenance message can't be empty.");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceMode, maintenanceMessage: message.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Request failed.");
      setSavedAt(body.settings.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
        <div>
          <p className="text-sm font-medium text-ink">
            {maintenanceMode ? "Platform is in maintenance mode" : "Platform is live"}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {maintenanceMode
              ? "New bets/spins are rejected on every game. Already-placed bets still resolve normally."
              : "All 5 games are accepting new bets/spins as usual."}
          </p>
        </div>
        <StatusBadge tone={maintenanceMode ? "critical" : "good"} label={maintenanceMode ? "Maintenance" : "Live"} />
      </div>

      <Button
        variant={maintenanceMode ? "secondary" : "danger"}
        onClick={() => setMaintenanceMode((v) => !v)}
      >
        {maintenanceMode ? "Turn maintenance mode off" : "Turn maintenance mode on"}
      </Button>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Message shown to players while in maintenance</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          className="resize-none rounded-lg border border-line bg-surface-raised px-3 py-2 text-ink outline-none focus:border-accent"
        />
      </label>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-ink-muted">Last updated {formatDateTime(savedAt)}</span>
        {error && <p className="text-sm text-critical">{error}</p>}
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
