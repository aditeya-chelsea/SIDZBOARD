import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Play, RefreshCw, RotateCw, Search, Square } from "lucide-react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { StatusBadge } from "../components/ui/StatusBadge";
import {
  controlService,
  fetchServices,
  isTauriRuntime,
} from "../lib/tauri";
import type { ServiceEntry, ServicesOverview } from "../types/telemetry";

type FilterScope = "all" | "active" | "failed" | "system" | "user";

export const ServicesPage: React.FC = () => {
  const [overview, setOverview] = useState<ServicesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterScope>("all");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    service: ServiceEntry;
    action: "start" | "stop" | "restart";
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadServices = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchServices();
      setOverview(data);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const filteredServices = useMemo(() => {
    if (!overview) return [];
    const q = query.trim().toLowerCase();
    return overview.services.filter((svc) => {
      if (filter === "active" && svc.activeState !== "active") return false;
      if (filter === "failed" && svc.activeState !== "failed") return false;
      if (filter === "system" && svc.scope !== "system") return false;
      if (filter === "user" && svc.scope !== "user") return false;
      if (!q) return true;
      return (
        svc.unit.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q)
      );
    });
  }, [overview, query, filter]);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    setFeedback(null);
    setError(null);
    try {
      const msg = await controlService(
        pendingAction.service.unit,
        pendingAction.action,
        pendingAction.service.scope
      );
      setFeedback(msg);
      setPendingAction(null);
      await loadServices();
    } catch (err) {
      setError(String(err));
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="panel-frame p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter systemd units or descriptions…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface-secondary/60 border border-line rounded-[4px] text-ink-primary placeholder:text-ink-muted focus:bg-surface-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center border border-line rounded-[4px] bg-surface-primary overflow-hidden">
            {(["all", "active", "failed", "system", "user"] as FilterScope[]).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 font-mono text-[11px] uppercase transition-colors ${
                    filter === f
                      ? "bg-ink-primary text-ink-inverse font-medium"
                      : "text-ink-secondary hover:bg-surface-secondary"
                  }`}
                >
                  {f}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={loadServices}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-line bg-surface-primary hover:bg-surface-secondary text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5 text-ink-secondary" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-[4px] border border-status-crit/30 bg-status-crit-bg text-xs font-mono text-status-crit">
          {error}
        </div>
      )}

      {feedback && (
        <div className="px-4 py-2.5 rounded-[4px] border border-status-ok/30 bg-status-ok-bg text-xs font-mono text-status-ok">
          {feedback}
        </div>
      )}

      <div className="panel-frame overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-mono text-xs text-ink-muted">
            Querying systemd units via systemctl…
          </div>
        ) : overview && !overview.available ? (
          <div className="p-8 text-center font-mono text-xs text-ink-muted">
            systemd service telemetry unavailable: {overview.message ?? "systemctl not found"}
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="p-8 text-center font-mono text-xs text-ink-muted">
            No matching services found.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-surface-secondary border-b border-line">
                <tr>
                  <th className="px-4 py-2.5 tech-label">Unit</th>
                  <th className="px-4 py-2.5 tech-label">Scope</th>
                  <th className="px-4 py-2.5 tech-label">Active State</th>
                  <th className="px-4 py-2.5 tech-label">Preset / Enabled</th>
                  <th className="px-4 py-2.5 tech-label text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                {filteredServices.slice(0, 250).map((svc) => {
                  const isActive = svc.activeState === "active";
                  const level = isActive
                    ? "ok"
                    : svc.activeState === "failed"
                    ? "crit"
                    : "neutral";
                  return (
                    <tr
                      key={`${svc.scope}:${svc.unit}`}
                      className="hover:bg-surface-secondary/40"
                    >
                      <td className="px-4 py-2.5 max-w-[380px]">
                        <div className="font-mono font-medium text-ink-primary truncate">
                          {svc.unit}
                        </div>
                        <div
                          className="text-[11px] text-ink-muted truncate"
                          title={svc.description}
                        >
                          {svc.description || "No unit description"}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] uppercase text-ink-secondary">
                        {svc.scope}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          level={level}
                          label={`${svc.activeState} (${svc.subState})`}
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-secondary">
                        {svc.unitFileState}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ service: svc, action: "start" })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border border-line bg-surface-primary hover:border-status-ok/40 hover:text-status-ok font-mono text-[11px]"
                            >
                              <Play className="w-2.5 h-2.5" />
                              Start
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({ service: svc, action: "restart" })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border border-line bg-surface-primary hover:border-accent/50 hover:text-accent font-mono text-[11px]"
                          >
                            <RotateCw className="w-2.5 h-2.5" />
                            Restart
                          </button>
                          {isActive && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ service: svc, action: "stop" })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border border-line bg-surface-primary hover:border-status-crit/40 hover:text-status-crit font-mono text-[11px]"
                            >
                              <Square className="w-2.5 h-2.5" />
                              Stop
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction
            ? `${pendingAction.action.toUpperCase()} Service Unit`
            : "Confirm Service Action"
        }
        description={
          pendingAction
            ? pendingAction.service.scope === "system"
              ? `This will invoke PolicyKit (pkexec) to ${pendingAction.action} system service "${pendingAction.service.unit}". You may be prompted for your desktop authentication password.`
              : `This will ${pendingAction.action} user service "${pendingAction.service.unit}" under your current systemd user session.`
            : ""
        }
        detail={
          pendingAction
            ? `systemctl ${
                pendingAction.service.scope === "user" ? "--user " : ""
              }${pendingAction.action} ${pendingAction.service.unit}`
            : undefined
        }
        confirmLabel={
          pendingAction
            ? `Confirm ${pendingAction.action}`
            : "Confirm"
        }
        destructive={pendingAction?.action === "stop"}
        busy={actionBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};

