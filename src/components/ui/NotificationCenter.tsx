import React, { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import { formatClockTime } from "../../lib/format";
import type { AppNotification } from "../../types/telemetry";

interface NotificationCenterProps {
  notifications: AppNotification[];
  toasts: AppNotification[];
  onDismissToast: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  toasts,
  onDismissToast,
  onMarkAllRead,
  onClearAll,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const levelBadge = (level: AppNotification["level"]) => {
    if (level === "crit") return "bg-status-crit";
    if (level === "warn") return "bg-status-warn";
    if (level === "ok") return "bg-status-ok";
    return "bg-accent";
  };

  return (
    <>
      {/* Bell Button + Dropdown (matching Image 1 notification bell) */}
      <div className="relative" ref={wrapRef}>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            if (!open && unreadCount > 0) onMarkAllRead();
          }}
          title="System Notifications"
          className="relative w-8 h-8 rounded-full bg-surface-primary border border-line hover:bg-surface-secondary flex items-center justify-center text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <Bell className="w-3.5 h-3.5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E06358] text-white text-[9.5px] font-semibold flex items-center justify-center animate-pulse">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="animate-drawer-pop absolute right-0 mt-2 w-[330px] rounded-xl bg-surface-primary border border-line-strong shadow-2xl z-50 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-surface-secondary border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-ink-primary">
                  System Notifications
                </span>
                <span className="px-1.5 py-0.5 rounded bg-surface-elevated text-[10px] text-ink-secondary">
                  {notifications.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  title="Mark all read"
                  className="p-1 rounded hover:bg-surface-elevated text-ink-secondary hover:text-ink-primary"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  title="Clear notifications"
                  className="p-1 rounded hover:bg-surface-elevated text-ink-secondary hover:text-status-crit"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-[300px] overflow-y-auto divide-y divide-line-subtle">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  No alerts yet. Threshold & export notices appear here.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-3.5 py-2.5 flex items-start gap-2.5 ${
                      n.read ? "opacity-75" : "bg-surface-secondary/40"
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${levelBadge(
                        n.level
                      )}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-primary truncate">
                          {n.title}
                        </span>
                        <span className="text-[10px] text-ink-muted shrink-0 tabular-nums">
                          {formatClockTime(n.timestampMs)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-secondary leading-snug">
                        {n.message}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Toast Stack (Top-Right below TopBar) */}
      {toasts.length > 0 && (
        <div className="fixed top-[68px] right-5 z-50 flex flex-col gap-2 w-[320px] pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto animate-toast-in rounded-xl bg-surface-primary/95 backdrop-blur-md border border-line-strong shadow-xl p-3 flex items-start gap-2.5"
            >
              <span
                className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${levelBadge(
                  t.level
                )}`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-ink-primary">
                  {t.title}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-secondary leading-snug break-words">
                  {t.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismissToast(t.id)}
                className="p-0.5 text-ink-muted hover:text-ink-primary"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

