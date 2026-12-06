import React, { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  detail?: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  detail,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md bg-surface-primary border border-line-strong rounded-md shadow-panel p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 p-2 rounded border ${
                destructive
                  ? "bg-status-crit-bg text-status-crit border-status-crit/20"
                  : "bg-accent-soft text-accent border-accent/25"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-sm font-semibold text-ink-primary"
              >
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="p-1 text-ink-muted hover:text-ink-primary rounded transition-colors"
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {detail && (
          <div className="mt-3.5 px-3 py-2 rounded bg-surface-secondary border border-line font-mono text-[11px] text-ink-primary break-all">
            {detail}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium rounded border border-line bg-surface-primary text-ink-primary hover:bg-surface-secondary transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors disabled:opacity-50 ${
              destructive
                ? "bg-status-crit text-white hover:opacity-90"
                : "bg-accent text-ink-inverse hover:bg-accent-hover"
            }`}
          >
            {busy ? "Executing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

