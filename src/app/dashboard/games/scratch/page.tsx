"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useApi } from "@/lib/hooks/useApi";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SCRATCH_RTP_OPTIONS, SCRATCH_MIN_BET_RANGE, SCRATCH_MAX_BET_RANGE } from "@/lib/games/scratch";
import { transactionStatusVisual } from "@/lib/status";
import { formatCredits, formatDateTime } from "@/lib/utils";
import type { Paginated, ScratchSettings, Transaction } from "@/lib/types";

export default function ScratchControlsPage() {
  const [tick, setTick] = useState(0);

  const {
    data: txData,
    error: txError,
    isLoading: txLoading,
  } = useApi<Paginated<Transaction>>(
    `/api/transactions?search=${encodeURIComponent("Scratch Card")}&pageSize=10&_r=${tick}`,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/games"
            className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="size-3.5" /> Games
          </Link>
          <h1 className="mt-1 text-xl font-semibold text-ink">Scratch Card — Controls</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Global game settings — no live-round monitor here, since a card resolves instantly in one request.
          </p>
        </div>
      </div>

      <SettingsPanel onSaved={() => setTick((t) => t + 1)} />

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
          <Link href="/dashboard/transactions?search=Scratch+Card" className="text-xs text-accent hover:underline">
            View all →
          </Link>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-page/60 text-left text-xs text-ink-muted">
                <th className="px-4 py-3 font-medium">Player</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {txError ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-critical">
                    {txError}
                  </td>
                </tr>
              ) : txLoading || !txData ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="px-4 py-3" colSpan={5}>
                      <Skeleton className="h-6" />
                    </td>
                  </tr>
                ))
              ) : txData.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">
                    No Scratch Card transactions yet.
                  </td>
                </tr>
              ) : (
                txData.items.map((tx) => {
                  const visual = transactionStatusVisual(tx.status);
                  return (
                    <tr key={tx.id} className="border-b border-line last:border-0 hover:bg-page/60">
                      <td className="px-4 py-3 text-ink">{tx.playerName}</td>
                      <td className="px-4 py-3 capitalize text-ink-secondary">{tx.type}</td>
                      <td className="px-4 py-3 tabular text-ink">{formatCredits(tx.amount)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={visual.tone} label={visual.label} />
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">{formatDateTime(tx.createdAt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function SettingsPanel({ onSaved }: { onSaved: () => void }) {
  const { data, isLoading } = useApi<{ settings: ScratchSettings }>("/api/games/scratch/settings");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Game settings</CardTitle>
      </CardHeader>
      <CardBody>
        {isLoading || !data ? <Skeleton className="h-24" /> : <SettingsForm initial={data.settings} onSaved={onSaved} />}
      </CardBody>
    </Card>
  );
}

// Only mounted once `initial` is loaded (see SettingsPanel), so useState can
// seed straight from it — no effect-based sync needed, same pattern as
// GameFormModal / the crash/crossing settings forms.
function SettingsForm({ initial, onSaved }: { initial: ScratchSettings; onSaved: () => void }) {
  const [rtp, setRtp] = useState(initial.rtp);
  const [minBet, setMinBet] = useState(String(initial.minBet));
  const [maxBet, setMaxBet] = useState(String(initial.maxBet));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(initial.updatedAt);

  async function handleSave() {
    setError(null);
    const minBetValue = Number(minBet);
    const maxBetValue = Number(maxBet);
    if (!Number.isInteger(minBetValue) || !Number.isInteger(maxBetValue)) {
      setError("Min/max bet must be whole numbers.");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/games/scratch/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rtp, minBet: minBetValue, maxBet: maxBetValue }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Request failed.");
      setSavedAt(body.settings.updatedAt);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          RTP is tuned by adjusting the &quot;No win&quot; tier&apos;s odds only — the paytable (2x/3x/5x/10x/25x)
          never changes, so a card that reveals a win always pays exactly what that tier promises.
        </p>
        <span className="shrink-0 text-xs text-ink-muted">Last updated {formatDateTime(savedAt)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">RTP</span>
          <select
            value={rtp}
            onChange={(e) => setRtp(Number(e.target.value))}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          >
            {SCRATCH_RTP_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">
            Min bet ({SCRATCH_MIN_BET_RANGE.min}–{SCRATCH_MIN_BET_RANGE.max})
          </span>
          <input
            type="number"
            min={SCRATCH_MIN_BET_RANGE.min}
            max={SCRATCH_MIN_BET_RANGE.max}
            value={minBet}
            onChange={(e) => setMinBet(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">
            Max bet ({SCRATCH_MAX_BET_RANGE.min}–{SCRATCH_MAX_BET_RANGE.max})
          </span>
          <input
            type="number"
            min={SCRATCH_MAX_BET_RANGE.min}
            max={SCRATCH_MAX_BET_RANGE.max}
            value={maxBet}
            onChange={(e) => setMaxBet(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      <div>
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </div>
  );
}
