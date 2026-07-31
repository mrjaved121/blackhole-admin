"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useApi } from "@/lib/hooks/useApi";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { MissionFormModal } from "@/components/rewards/MissionFormModal";
import { AchievementFormModal } from "@/components/rewards/AchievementFormModal";
import { REWARD_METRIC_LABELS } from "@/lib/rewards/constants";
import { formatDateTime } from "@/lib/utils";
import type {
  AchievementDefinition,
  DailyBonusSettings,
  MissionDefinition,
  NewAchievementInput,
  NewMissionInput,
} from "@/lib/types";

type Tab = "missions" | "achievements" | "dailyBonus";

export default function RewardsPage() {
  const [tab, setTab] = useState<Tab>("missions");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Rewards</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Missions, achievements, and the daily bonus — server-verified against actual play history, not
          self-reported by the app. See each tab for details.
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            ["missions", "Missions"],
            ["achievements", "Achievements"],
            ["dailyBonus", "Daily Bonus"],
          ] as const
        ).map(([value, label]) => (
          <Button key={value} variant={tab === value ? "primary" : "secondary"} size="sm" onClick={() => setTab(value)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === "missions" && <MissionsTab />}
      {tab === "achievements" && <AchievementsTab />}
      {tab === "dailyBonus" && <DailyBonusTab />}
    </div>
  );
}

function MissionsTab() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MissionDefinition | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading } = useApi<{ missions: MissionDefinition[] }>(`/api/rewards/missions?_r=${refreshKey}`);

  function refresh() {
    setRefreshKey((k) => k + 1);
  }

  async function handleSubmit(input: NewMissionInput) {
    const url = editing ? `/api/rewards/missions/${editing.id}` : "/api/rewards/missions";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error ?? "Request failed.");
    setModalOpen(false);
    setEditing(null);
    refresh();
  }

  async function handleToggleActive(mission: MissionDefinition) {
    setBusyId(mission.id);
    try {
      await fetch(`/api/rewards/missions/${mission.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !mission.active }),
      });
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(mission: MissionDefinition) {
    if (!window.confirm(`Delete mission "${mission.title}"? This can't be undone.`)) return;
    setBusyId(mission.id);
    try {
      await fetch(`/api/rewards/missions/${mission.id}`, { method: "DELETE" });
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Missions</CardTitle>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="size-4" /> Add mission
        </Button>
      </CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-page/60 text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Metric</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Reward</th>
              <th className="px-4 py-3 font-medium">Period</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading || !data ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-line">
                  <td className="px-4 py-3" colSpan={7}>
                    <Skeleton className="h-6" />
                  </td>
                </tr>
              ))
            ) : data.missions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                  No missions yet.
                </td>
              </tr>
            ) : (
              data.missions.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-0 hover:bg-page/60">
                  <td className="px-4 py-3">
                    <p className="text-ink">{m.title}</p>
                    <p className="text-xs text-ink-muted">{m.id}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{REWARD_METRIC_LABELS[m.metric]}</td>
                  <td className="px-4 py-3 tabular text-ink">{m.target}</td>
                  <td className="px-4 py-3 tabular text-ink">{m.rewardCoins} CR</td>
                  <td className="px-4 py-3 capitalize text-ink-secondary">{m.period}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggleActive(m)}
                      disabled={busyId === m.id}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        m.active ? "bg-good/10 text-good" : "bg-ink-muted/10 text-ink-muted"
                      }`}
                    >
                      {m.active ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditing(m);
                          setModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" disabled={busyId === m.id} onClick={() => handleDelete(m)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <MissionFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
      />
    </Card>
  );
}

function AchievementsTab() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AchievementDefinition | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading } = useApi<{ achievements: AchievementDefinition[] }>(
    `/api/rewards/achievements?_r=${refreshKey}`,
  );

  function refresh() {
    setRefreshKey((k) => k + 1);
  }

  async function handleSubmit(input: NewAchievementInput) {
    const url = editing ? `/api/rewards/achievements/${editing.id}` : "/api/rewards/achievements";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error ?? "Request failed.");
    setModalOpen(false);
    setEditing(null);
    refresh();
  }

  async function handleToggleActive(achievement: AchievementDefinition) {
    setBusyId(achievement.id);
    try {
      await fetch(`/api/rewards/achievements/${achievement.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !achievement.active }),
      });
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(achievement: AchievementDefinition) {
    if (!window.confirm(`Delete achievement "${achievement.title}"? This can't be undone.`)) return;
    setBusyId(achievement.id);
    try {
      await fetch(`/api/rewards/achievements/${achievement.id}`, { method: "DELETE" });
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Achievements</CardTitle>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="size-4" /> Add achievement
        </Button>
      </CardHeader>
      <p className="px-5 pb-3 text-xs text-ink-muted">
        Lifetime, never reset. Reward of 0 means cosmetic-only (badge unlocks automatically, nothing to claim) —
        set a reward above 0 to make it payable.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-page/60 text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Metric</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Reward</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading || !data ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-line">
                  <td className="px-4 py-3" colSpan={6}>
                    <Skeleton className="h-6" />
                  </td>
                </tr>
              ))
            ) : data.achievements.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                  No achievements yet.
                </td>
              </tr>
            ) : (
              data.achievements.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-page/60">
                  <td className="px-4 py-3">
                    <p className="text-ink">{a.title}</p>
                    <p className="text-xs text-ink-muted">{a.description}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{REWARD_METRIC_LABELS[a.metric]}</td>
                  <td className="px-4 py-3 tabular text-ink">{a.target}</td>
                  <td className="px-4 py-3 tabular text-ink">{a.rewardCoins > 0 ? `${a.rewardCoins} CR` : "Cosmetic"}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggleActive(a)}
                      disabled={busyId === a.id}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        a.active ? "bg-good/10 text-good" : "bg-ink-muted/10 text-ink-muted"
                      }`}
                    >
                      {a.active ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditing(a);
                          setModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" disabled={busyId === a.id} onClick={() => handleDelete(a)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AchievementFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
      />
    </Card>
  );
}

function DailyBonusTab() {
  const { data, isLoading } = useApi<{ settings: DailyBonusSettings }>("/api/rewards/daily-bonus");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily Bonus</CardTitle>
      </CardHeader>
      <CardBody>
        {isLoading || !data ? <Skeleton className="h-32" /> : <DailyBonusForm initial={data.settings} />}
      </CardBody>
    </Card>
  );
}

function DailyBonusForm({ initial }: { initial: DailyBonusSettings }) {
  const [requiredRounds, setRequiredRounds] = useState(String(initial.requiredRounds));
  const [rewardCoins, setRewardCoins] = useState(String(initial.rewardCoins));
  const [active, setActive] = useState(initial.active);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(initial.updatedAt);

  async function handleSave() {
    setError(null);
    const roundsValue = Number(requiredRounds);
    const rewardValue = Number(rewardCoins);
    if (!Number.isInteger(roundsValue) || roundsValue <= 0) {
      setError("Required rounds must be a positive whole number.");
      return;
    }
    if (!Number.isInteger(rewardValue) || rewardValue <= 0) {
      setError("Reward must be a positive whole number.");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/rewards/daily-bonus", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requiredRounds: roundsValue, rewardCoins: rewardValue, active }),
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
      <p className="text-xs text-ink-muted">
        Rewards a player once per calendar day (UTC) for playing this many rounds across any of the 5 games,
        verified from server round history — same "any_game_rounds" metric missions use.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Rounds required</span>
          <input
            type="number"
            min={1}
            value={requiredRounds}
            onChange={(e) => setRequiredRounds(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Reward (coins)</span>
          <input
            type="number"
            min={1}
            value={rewardCoins}
            onChange={(e) => setRewardCoins(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-ink-secondary">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="size-4 rounded border-line accent-accent"
        />
        Enabled
      </label>

      {error && <p className="text-sm text-critical">{error}</p>}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-ink-muted">Last updated {formatDateTime(savedAt)}</span>
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
