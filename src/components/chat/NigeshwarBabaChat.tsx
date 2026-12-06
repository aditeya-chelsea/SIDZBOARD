import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, X } from "lucide-react";
import babaLogo from "../../assets/nigeshwar-baba.png";
import {
  formatBytes,
  formatBytesPerSec,
  formatFreqMhz,
  formatTemp,
  formatUptime,
} from "../../lib/format";
import {
  fetchDatabaseDiagnostics,
  fetchHardwareInventory,
  fetchProcesses,
  fetchServices,
  isTauriRuntime,
} from "../../lib/tauri";
import type { LiveTelemetrySnapshot, NavSection } from "../../types/telemetry";

interface ChatMessage {
  id: string;
  sender: "baba" | "user";
  text: string;
  timestamp: string;
}

interface NigeshwarBabaChatProps {
  snapshot: LiveTelemetrySnapshot | null;
  onNavigate: (section: NavSection) => void;
  onExportPdf: () => void;
  onExportCsv: () => void;
}

const QUICK_PROMPTS = [
  "How is my system health?",
  "Tell me about CPU & thermals",
  "Battery & power status",
  "GPU & VRAM report",
  "Top CPU & RAM processes",
  "Storage & network status",
];

export const NigeshwarBabaChat: React.FC<NigeshwarBabaChatProps> = ({
  snapshot,
  onNavigate,
  onExportPdf,
  onExportCsv,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "baba",
      text: "Pranam! I am Nigeshwar Baba, your local Linux telemetry sage. Ask me about your CPU, thermals, RTX GPU, battery health, top processes, storage, services, or type 'export pdf' anytime.",
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, thinking, open]);

  const generateBabaReply = async (queryRaw: string): Promise<string> => {
    const q = queryRaw.trim().toLowerCase();

    if (!snapshot) {
      return "My third eye is still waiting for the first kernel tick from /proc. Give me a moment and ask again!";
    }

    if (q.includes("export") && q.includes("pdf")) {
      onExportPdf();
      return "Initiating a full PDF system intelligence report into your Downloads folder right away.";
    }
    if (q.includes("export") && q.includes("csv")) {
      onExportCsv();
      return "Generating a complete CSV hardware & telemetry export into your Downloads folder now.";
    }
    if (q.includes("game") || q.includes("play") || q.includes("arcade")) {
      onNavigate("games");
      return "Opening the Arcade chamber! Test your reflexes, play Kernel Snake, or challenge the Bus Sequencer.";
    }

    if (q.includes("bat") || q.includes("power") || q.includes("charge")) {
      if (!isTauriRuntime()) {
        return "Battery sysfs nodes require the native Linux runtime.";
      }
      const hw = await fetchHardwareInventory();
      const ac =
        hw.acOnline === null
          ? "Mains status unknown"
          : hw.acOnline
          ? "AC mains connected"
          : "Running on battery";
      if (hw.batteries.length === 0) {
        return `Power check: ${ac}. No battery cell is exposed under /sys/class/power_supply.`;
      }
      const b = hw.batteries[0];
      return `Power wisdom (${ac}): ${b.name} is ${b.status} at ${
        b.capacityPercent ?? "?"
      }%. Design health is ${
        b.healthPercent !== null ? `${b.healthPercent.toFixed(1)}%` : "Unavailable"
      }, drawing ${
        b.powerWatts !== null ? `${b.powerWatts.toFixed(2)} W` : "N/A"
      } at ${
        b.voltageVolts !== null ? `${b.voltageVolts.toFixed(2)} V` : "N/A"
      }${b.cycleCount ? ` (${b.cycleCount} cycles)` : ""}.`;
    }

    if (q.includes("process") || q.includes("top") || q.includes("hog") || q.includes("pid")) {
      if (!isTauriRuntime()) {
        return "Process scanning requires the native Linux runtime.";
      }
      const procs = await fetchProcesses();
      const topCpu = [...procs.processes]
        .sort((a, b) => b.cpuPercent - a.cpuPercent)
        .slice(0, 3)
        .map((p) => `${p.name} (${p.cpuPercent.toFixed(1)}%)`)
        .join(", ");
      const topMem = [...procs.processes]
        .sort((a, b) => b.memoryBytes - a.memoryBytes)
        .slice(0, 3)
        .map((p) => `${p.name} (${formatBytes(p.memoryBytes)})`)
        .join(", ");
      return `Active tasks: ${procs.totalCount} total (${procs.runningCount} running).\n• Top CPU: ${topCpu}\n• Top RAM: ${topMem}`;
    }

    if (q.includes("service") || q.includes("systemd") || q.includes("daemon")) {
      if (!isTauriRuntime()) {
        return "Systemd inspection requires the native Linux runtime.";
      }
      const svcs = await fetchServices();
      if (!svcs.available) {
        return `Systemd inspection unavailable: ${svcs.message ?? "systemctl missing"}`;
      }
      const active = svcs.services.filter((s) => s.activeState === "active").length;
      const failed = svcs.services.filter((s) => s.activeState === "failed");
      const failedNames =
        failed.length > 0
          ? ` Failed units: ${failed.map((f) => f.unit).join(", ")}.`
          : " Zero failed units!";
      return `Systemd report: ${active} active services out of ${svcs.services.length} units.${failedNames}`;
    }

    if (q.includes("gpu") || q.includes("nvidia") || q.includes("vram") || q.includes("rtx")) {
      const g = snapshot.gpu.gpus[0];
      if (!g) {
        return "No dedicated GPU telemetry device is currently exposed.";
      }
      return `Graphics vision (${snapshot.gpu.source}): ${g.name} (driver ${
        g.driverVersion ?? "N/A"
      }). Load is ${
        g.utilizationPercent !== null ? `${g.utilizationPercent.toFixed(1)}%` : "N/A"
      }, VRAM ${g.memoryUsedMib ?? "?"}/${g.memoryTotalMib ?? "?"} MiB, Temp ${formatTemp(
        g.temperatureCelsius
      )}, Power ${
        g.powerDrawWatts !== null ? `${g.powerDrawWatts.toFixed(1)} W` : "N/A"
      }, Clock ${g.clockGraphicsMhz ?? "?"} MHz.`;
    }

    if (q.includes("cpu") || q.includes("temp") || q.includes("thermal") || q.includes("hot")) {
      return `Processor meditation: ${snapshot.identity.cpuModel} running at ${snapshot.cpu.usagePercent.toFixed(
        1
      )}% load (${formatFreqMhz(
        snapshot.cpu.averageFrequencyMhz
      )} avg). Package temperature is ${formatTemp(
        snapshot.temperatures.cpuCelsius
      )} across ${snapshot.temperatures.sensors.length} hwmon sensors. Load averages: ${snapshot.cpu.loadAvg1m.toFixed(
        2
      )}, ${snapshot.cpu.loadAvg5m.toFixed(2)}, ${snapshot.cpu.loadAvg15m.toFixed(2)}.`;
    }

    if (q.includes("ram") || q.includes("mem") || q.includes("swap")) {
      return `Memory balance: ${formatBytes(
        snapshot.memory.usedBytes
      )} used of ${formatBytes(
        snapshot.memory.totalBytes
      )} (${snapshot.memory.usagePercent.toFixed(
        1
      )}%). ${formatBytes(snapshot.memory.availableBytes)} remains available, with ${formatBytes(
        snapshot.memory.cachedBytes
      )} cached and Swap at ${formatBytes(
        snapshot.memory.swapUsedBytes
      )} / ${formatBytes(snapshot.memory.swapTotalBytes)}.`;
    }

    if (q.includes("stor") || q.includes("disk") || q.includes("nvme") || q.includes("net") || q.includes("ip")) {
      const root =
        snapshot.storage.mounts.find((m) => m.mountPoint === "/") ??
        snapshot.storage.mounts[0];
      const activeNet = snapshot.network.interfaces.filter(
        (i) => !i.isLoopback && i.status === "up"
      );
      const ipStr =
        activeNet.flatMap((i) => i.ipv4Addresses).join(", ") || "No active IPv4";
      return `Storage & Network flow:\n• Primary mount (${
        root?.mountPoint ?? "/"
      }): ${root ? formatBytes(root.usedBytes) : "?"} / ${
        root ? formatBytes(root.totalBytes) : "?"
      } (${root ? root.usagePercent.toFixed(1) : "0"}% used)\n• Disk I/O: R ${formatBytesPerSec(
        snapshot.storage.totalReadBytesPerSec
      )} / W ${formatBytesPerSec(
        snapshot.storage.totalWriteBytesPerSec
      )}\n• Network (${ipStr}): ↓ ${formatBytesPerSec(
        snapshot.network.totalRxBytesPerSec
      )} · ↑ ${formatBytesPerSec(snapshot.network.totalTxBytesPerSec)}`;
    }

    if (q.includes("db") || q.includes("history") || q.includes("sqlite")) {
      if (!isTauriRuntime()) return "SQLite diagnostics require the native runtime.";
      const db = await fetchDatabaseDiagnostics();
      return `SQLite chronicles at ${db.path}: ${db.rowCount.toLocaleString()} historical samples stored (${formatBytes(
        db.sizeBytes
      )}). Status: ${db.healthy ? "Healthy" : db.lastError ?? "Error"}.`;
    }

    // General holistic overview answer
    return `Host ${snapshot.identity.hostname} (${snapshot.identity.distro}, kernel ${
      snapshot.identity.kernel
    }) has been awake for ${formatUptime(
      snapshot.identity.uptimeSeconds
    )}.\n• CPU: ${snapshot.cpu.usagePercent.toFixed(1)}% (${formatTemp(
      snapshot.temperatures.cpuCelsius
    )})\n• Memory: ${formatBytes(snapshot.memory.usedBytes)} / ${formatBytes(
      snapshot.memory.totalBytes
    )} (${snapshot.memory.usagePercent.toFixed(1)}%)\n• GPU: ${
      snapshot.gpu.primaryUtilizationPercent !== null
        ? `${snapshot.gpu.primaryUtilizationPercent.toFixed(0)}% (${formatTemp(
            snapshot.gpu.primaryTemperatureCelsius
          )})`
        : "Unavailable"
    }\nAsk specifically about battery, top processes, services, storage, or 'export pdf'.`;
  };

  const handleSend = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || thinking) return;

    const nowTime = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        sender: "user",
        text: query,
        timestamp: nowTime,
      },
    ]);
    if (!textOverride) setInput("");
    setThinking(true);

    try {
      await new Promise((r) => setTimeout(r, 340));
      const reply = await generateBabaReply(query);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: "baba",
          text: reply,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `b-err-${Date.now()}`,
          sender: "baba",
          text: `A tremor in the system bus: ${String(err)}`,
          timestamp: nowTime,
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div className="animate-drawer-pop mb-3 w-[370px] sm:w-[400px] h-[510px] rounded-2xl bg-surface-primary border border-line-strong shadow-2xl flex flex-col overflow-hidden">
          {/* Baba Header */}
          <div className="px-4 py-3 bg-surface-secondary border-b border-line flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <span className="absolute inset-0 rounded-full bg-accent/30 animate-baba-halo" />
                <div className="relative w-10 h-10 rounded-full bg-[#F4F1EA] border border-accent/60 p-1 overflow-hidden flex items-center justify-center">
                  <img
                    src={babaLogo}
                    alt="Nigeshwar Baba"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-ink-primary">
                    Nigeshwar Baba
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                </div>
                <div className="text-[11px] text-ink-secondary flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-status-ok" />
                  <span>Offline System Sage · Live Kernel Telemetry</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-full hover:bg-surface-elevated text-ink-secondary hover:text-ink-primary transition-colors"
              aria-label="Close Nigeshwar Baba"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-canvas/55"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.sender === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                    m.sender === "user"
                      ? "bg-accent text-ink-inverse font-medium rounded-br-sm"
                      : "bg-surface-secondary border border-line text-ink-primary rounded-bl-sm"
                  }`}
                >
                  {m.text}
                  <div
                    className={`mt-1 text-[9.5px] opacity-65 ${
                      m.sender === "user" ? "text-right" : "text-left"
                    }`}
                  >
                    {m.timestamp}
                  </div>
                </div>
              </div>
            ))}

            {thinking && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-surface-secondary border border-line text-xs text-ink-secondary flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce"
                    style={{ animationDelay: "120ms" }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce"
                    style={{ animationDelay: "240ms" }}
                  />
                  <span className="ml-1 italic">Consulting /proc &amp; /sys…</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Chips */}
          <div className="px-3 py-2 border-t border-line-subtle bg-surface-primary flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSend(prompt)}
                className="px-2.5 py-1 rounded-full bg-surface-secondary hover:bg-surface-elevated border border-line text-[10.5px] text-ink-secondary hover:text-ink-primary whitespace-nowrap transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 border-t border-line bg-surface-secondary flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Nigeshwar Baba about your machine…"
              className="flex-1 px-3 py-2 rounded-xl bg-surface-primary border border-line text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="w-9 h-9 rounded-xl bg-accent text-ink-inverse flex items-center justify-center hover:bg-accent-hover transition-colors disabled:opacity-45"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Animated Medallion Launcher */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Ask Nigeshwar Baba"
        className="group relative flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full bg-surface-primary border border-line-strong shadow-2xl hover:border-accent/60 transition-all animate-baba-float"
      >
        <span className="relative flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-accent/35 animate-baba-halo" />
          <span className="relative w-10 h-10 rounded-full bg-[#F4F1EA] border border-accent p-1 overflow-hidden flex items-center justify-center">
            <img
              src={babaLogo}
              alt="Nigeshwar Baba"
              className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-300"
            />
          </span>
        </span>
        <div className="text-left leading-tight">
          <div className="text-xs font-semibold text-ink-primary">
            Nigeshwar Baba
          </div>
          <div className="text-[10px] text-accent">Ask System AI</div>
        </div>
      </button>
    </div>
  );
};

