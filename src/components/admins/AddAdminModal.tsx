"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { AdminRole } from "@/lib/types";

export interface NewAdminInput {
  email: string;
  name: string;
  role: AdminRole;
  password: string;
}

interface AddAdminModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewAdminInput) => Promise<void>;
}

export function AddAdminModal({ open, onClose, onSubmit }: AddAdminModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Invite admin">
      {open && <AddAdminForm onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function AddAdminForm({ onClose, onSubmit }: { onClose: () => void; onSubmit: (input: NewAdminInput) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<AdminRole>("admin");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (!email.trim().includes("@")) {
      setError("A valid email is required.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({ email: email.trim(), name: name.trim(), role, password });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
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

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Temporary password</span>
        <input
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-ink-secondary">Role</span>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as AdminRole)}
          className="h-10 rounded-lg border border-line bg-surface-raised px-3 text-ink outline-none focus:border-accent"
        >
          <option value="superadmin">Superadmin</option>
          <option value="admin">Admin</option>
          <option value="analyst">Analyst</option>
        </select>
      </label>

      <p className="text-xs text-ink-muted">
        Only superadmins can manage other admin accounts (invite, change role, remove) — that&apos;s the one role
        distinction currently enforced. Admin vs. analyst is a label for now, not yet a permission difference.
      </p>
      <p className="text-xs text-ink-muted">
        No email provider is connected, so there&apos;s no invite email — share this password with them directly and
        have them change it after their first sign-in.
      </p>

      {error && <p className="text-sm text-critical">{error}</p>}

      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Inviting…" : "Invite admin"}
        </Button>
      </div>
    </form>
  );
}
