"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { Modal } from "@/components/ui/modal";

type NameDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  initialName?: string;
  /** Saves the name; a thrown error's message (a clash, a bad length) shows under the field. */
  onSubmit: (name: string) => Promise<void>;
};

/** Names a new list or renames one; the API's own message explains a name it refuses. */
export function ListNameDialog({
  open,
  onOpenChange,
  title,
  submitLabel,
  initialName = "",
  onSubmit,
}: NameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputId = useId();
  const errorId = useId();

  const change = (next: boolean) => {
    if (next) {
      setName(initialName);
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(name.trim());
      onOpenChange(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={change} title={title} className="max-w-md">
      <form onSubmit={submit} className="grid gap-4 p-4">
        <div className="grid gap-1.5">
          <label htmlFor={inputId} className="text-sm font-medium text-fg-2">
            Name
          </label>
          <input
            id={inputId}
            value={name}
            maxLength={80}
            autoComplete="off"
            placeholder="e.g. Laval plumbers to call"
            onChange={(event) => setName(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cx(
              "h-10 rounded-md border border-border-strong bg-surface px-3 text-base text-fg placeholder:text-fg-3",
              focusRing,
              "focus-visible:outline-offset-0",
            )}
          />
          {error && (
            <p id={errorId} className="text-sm text-fg-2">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={() => change(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!name.trim()}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

/** Asks before something that cannot be undone. The confirm button is not red: red is for leads. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} className="max-w-md">
      <div className="grid gap-4 p-4">
        <div className="text-base text-fg-2">{children}</div>
        {error && <p className="text-sm text-fg-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
