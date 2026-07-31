"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { REWARD_METRIC_LABELS, REWARD_METRICS } from "@/lib/rewards/constants";
import type { AchievementDefinition, NewAchievementInput, RewardMetric } from "@/lib/types";

interface AchievementFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewAchievementInput) => Promise<void>;
  initial?: AchievementDefinition | null;
}

export function AchievementFormModal({ open, onClose, onSubmit, initial }: AchievementFormModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit achievement" : "Add achievement"}>
      {open && <AchievementForm initial={initial} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function AchievementForm({
  initial,
  onClose,
  onSubmit,
}: {
  initial?: AchievementDefinition | null;
  onClose: () => void;
  onSubmit: (input: NewAchievementInput) => Promise<void>;
}) {
  const [id, setId] = useState(initial?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [metric, setMetric] = useState<RewardMetric>(initial?.metric ?? "slots_wins");
  const [target, setTarget] = useState(String(initial?.target ?? 1));
  const [rewardCoins, setRewardCoins] = useState(String(initial?.rewardCoins ?? 0));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!initial && !/^[a-z0-9_]+$/.test(id)) {
      setError("id must be lowercase letters, digits, and underscores only.");
      return;
    }
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }
    const targetValue = Number(target);
    const rewardValue = Number(rewardCoins);
    if (!Number.isInteger(targetValue) || targetValue <= 0) {
      setError("Target must be a positive whole number.");
      return;
    }
    if (!Number.isInteger(rewardValue) || rewardValue < 0) {
      setError("Reward must be zero or a positive whole number.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        id: id.trim(),
        title: title.trim(),
        description: description.trim(),
        metric,
        target: targetValue,
        rewardCoins: rewardValue,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">ID (stable key, can&apos;t change later)</span>
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          disabled={!!initial}
          placeholder="e.g. high_roller_2"
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent disabled:opacity-60"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Description</span>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Metric — what progress is measured against</span>
        <select
          value={metric}
          onChange={(e) => setMetric(e.target.value as RewardMetric)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        >
          {REWARD_METRICS.map((m) => (
            <option key={m} value={m}>
              {REWARD_METRIC_LABELS[m]}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Target</span>
          <input
            type="number"
            min={1}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Reward (coins, 0 = cosmetic only)</span>
          <input
            type="number"
            min={0}
            value={rewardCoins}
            onChange={(e) => setRewardCoins(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
      </div>

      {error && <p className="text-sm text-critical">{error}</p>}

      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : initial ? "Save changes" : "Add achievement"}
        </Button>
      </div>
    </form>
  );
}
