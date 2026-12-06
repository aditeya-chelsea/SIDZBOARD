import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, RefreshCw, Search, Square } from "lucide-react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { StatusBadge } from "../components/ui/StatusBadge";
import { formatBytes } from "../lib/format";
import { fetchProcesses, isTauriRuntime, terminateProcess } from "../lib/tauri";
import type { ProcessEntry, ProcessSnapshot } from "../types/telemetry";

type SortField = "cpuPercent" | "memoryBytes" | "pid" | "name" | "user";

export const ProcessesPage: React.FC = () => {
  const [snapshot, setSnapshot] = useState<ProcessSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("cpuPercent");
  const [sortAsc, setSortAsc] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [targetProc, setTargetProc] = useState<{
    proc: ProcessEntry;
    force: boolean;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadProcesses = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchProcesses();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProcesses();
    if (!autoRefresh) return;
    const id = window.setInterval(loadProcesses, 2000);
    return () => window.clearInterval(id);
  }, [loadProcesses, autoRefresh]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === "name" || field === "user" || field === "pid");
    }
  };

  const filteredAndSorted = useMemo(() => {
    if (!snapshot) return [];
    const q = query.trim().toLowerCase();
    const filtered = q
      ? snapshot.processes.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.command.toLowerCase().includes(q) ||
            p.user.toLowerCase().includes(q) ||
            String(p.pid).includes(q)
        )
      : snapshot.processes;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "cpuPercent":
          cmp = a.cpuPercent - b.cpuPercent;
          break;
        case "memoryBytes":
          cmp = a.memoryBytes - b.memoryBytes;
          break;
        case "pid":
          cmp = a.pid - b.pid;
          break;
        case "name":
          cmp = a.name.localeCompare(b.name);
          break;
        case "user":
          cmp = a.user.localeCompare(b.user);
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [snapshot, query, sortField, sortAsc]);

  const handleConfirmTerminate = async () => {
    if (!targetProc) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      await terminateProcess(targetProc.proc.pid, targetProc.force);
      setActionFeedback(
        `Sent ${targetProc.force ? "SIGKILL" : "SIGTERM"} to ${targetProc.proc.name} (PID ${targetProc.proc.pid}).`
      );
      setTargetProc(null);
      await loadProcesses();
    } catch (err) {
      setError(String(err));
      setTargetProc(null);
    } finally {
      setActionBusy(false);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-accent" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-accent" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="panel-frame p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by process name, PID, user, or command…"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface-secondary/60 border border-line rounded-[4px] text-ink-primary placeholder:text-ink-muted focus:bg-surface-primary"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          {snapshot && (
            <div className="font-mono text-[11px] text-ink-secondary tabular-nums">
              {filteredAndSorted.length} shown · {snapshot.totalCount} total ·{" "}
              {snapshot.runningCount} running
            </div>
          )}

          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-mono transition-colors ${
              autoRefresh
                ? "bg-accent-soft border-accent/30 text-accent font-medium"
                : "bg-surface-primary border-line text-ink-secondary"
            }`}
          >
            {autoRefresh ? "LIVE 2s" : "PAUSED"}
          </button>

          <button
            type="button"
            onClick={loadProcesses}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-line bg-surface-primary hover:bg-surface-secondary text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5 text-ink-secondary" />
            Poll
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-[4px] border border-status-crit/30 bg-status-crit-bg text-xs text-status-crit font-mono">
          {error}
        </div>
      )}

      {actionFeedback && (
        <div className="px-4 py-2.5 rounded-[4px] border border-status-ok/30 bg-status-ok-bg text-xs text-status-ok font-mono">
          {actionFeedback}
        </div>
      )}

      {/* Process Table */}
      <div className="panel-frame overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs font-mono text-ink-muted">
            Scanning /proc process table…
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-ink-muted">
            No matching processes found.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-surface-secondary border-b border-line">
                <tr>
                  <th className="px-3.5 py-2.5 tech-label">
                    <button
                      type="button"
                      onClick={() => handleSort("pid")}
                      className="hover:text-ink-primary"
                    >
                      PID {renderSortIcon("pid")}
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 tech-label">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="hover:text-ink-primary"
                    >
                      Process {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 tech-label">
                    <button
                      type="button"
                      onClick={() => handleSort("user")}
                      className="hover:text-ink-primary"
                    >
                      User {renderSortIcon("user")}
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 tech-label">State</th>
                  <th className="px-3.5 py-2.5 tech-label text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("cpuPercent")}
                      className="hover:text-ink-primary"
                    >
                      CPU % {renderSortIcon("cpuPercent")}
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 tech-label text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("memoryBytes")}
                      className="hover:text-ink-primary"
                    >
                      Memory {renderSortIcon("memoryBytes")}
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 tech-label text-right">Thr</th>
                  <th className="px-3.5 py-2.5 tech-label text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                {filteredAndSorted.slice(0, 250).map((proc) => (
                  <tr
                    key={proc.pid}
                    className="hover:bg-surface-secondary/45 transition-colors"
                  >
                    <td className="px-3.5 py-2 font-mono text-ink-secondary tabular-nums">
                      {proc.pid}
                    </td>
                    <td className="px-3.5 py-2 max-w-[340px]">
                      <div className="font-medium text-ink-primary truncate">
                        {proc.name}
                      </div>
                      <div
                        className="font-mono text-[10.5px] text-ink-muted truncate"
                        title={proc.command}
                      >
                        {proc.command}
                      </div>
                    </td>
                    <td className="px-3.5 py-2 font-mono text-ink-secondary">
                      {proc.user}
                    </td>
                    <td className="px-3.5 py-2">
                      <StatusBadge
                        level={
                          proc.state === "R"
                            ? "ok"
                            : proc.state === "Z" || proc.state === "D"
                            ? "warn"
                            : "neutral"
                        }
                        label={proc.state}
                      />
                    </td>
                    <td className="px-3.5 py-2 font-mono text-right tabular-nums font-medium text-ink-primary">
                      {proc.cpuPercent.toFixed(1)}%
                    </td>
                    <td className="px-3.5 py-2 font-mono text-right tabular-nums text-ink-primary">
                      {formatBytes(proc.memoryBytes)}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-right tabular-nums text-ink-muted">
                      {proc.threads}
                    </td>
                    <td className="px-3.5 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={proc.pid <= 1}
                          onClick={() => setTargetProc({ proc, force: false })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border border-line bg-surface-primary hover:border-status-crit/40 hover:text-status-crit text-[11px] font-mono transition-colors disabled:opacity-40"
                          title="Send SIGTERM"
                        >
                          <Square className="w-2.5 h-2.5" />
                          End
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={targetProc !== null}
        title={
          targetProc?.force
            ? "Force Terminate Process (SIGKILL)"
            : "Terminate Process (SIGTERM)"
        }
        description={
          targetProc
            ? `Are you sure you want to send ${
                targetProc.force ? "SIGKILL" : "SIGTERM"
              } to "${targetProc.proc.name}"? Unsaved state inside the process may be lost.`
            : ""
        }
        detail={
          targetProc
            ? `PID ${targetProc.proc.pid} · User: ${targetProc.proc.user} · Command: ${targetProc.proc.command}`
            : undefined
        }
        confirmLabel={targetProc?.force ? "Force Kill" : "Terminate Process"}
        destructive
        busy={actionBusy}
        onConfirm={handleConfirmTerminate}
        onCancel={() => setTargetProc(null)}
      />
    </div>
  );
};

