"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { NewPlayerInput } from "@/lib/types";

interface AddPlayerModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewPlayerInput) => Promise<void>;
}

// The form fields live in this shell that only mounts while the modal is
// open, so remounting on every open/close is what resets the fields — same
// convention as NewsFormModal/PurchaseGuideFormModal.
export function AddPlayerModal({ open, onClose, onSubmit }: AddPlayerModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Add player">
      {open && <AddPlayerForm onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function AddPlayerForm({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (input: NewPlayerInput) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [creditBalance, setCreditBalance] = useState("0");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!displayName.trim()) {
      setError("Display name is required.");
      return;
    }
    if (!email.trim().includes("@")) {
      setError("A valid email is required.");
      return;
    }
    const balance = creditBalance.trim() ? Number(creditBalance) : 0;
    if (!Number.isFinite(balance) || balance < 0) {
      setError("Starting balance must be a non-negative number.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        displayName: displayName.trim(),
        email: email.trim(),
        country: country.trim() || undefined,
        creditBalance: balance,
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
        <span className="text-ink-secondary">Display name</span>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Email</span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Country (optional)</span>
          <input
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Unknown"
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-ink-secondary">Starting balance</span>
          <input
            type="number"
            min={0}
            value={creditBalance}
            onChange={(e) => setCreditBalance(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
          />
        </label>
      </div>

      <p className="text-xs text-ink-muted">
        Creates an account with no device or login attached — it shows as guest-only until the player signs in
        from the mobile app with this email.
      </p>

      {error && <p className="text-sm text-critical">{error}</p>}

      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding…" : "Add player"}
        </Button>
      </div>
    </form>
  );
}
