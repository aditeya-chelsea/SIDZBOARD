import React from "react";
import {
  Activity,
  Cpu,
  Gamepad2,
  HardDrive,
  LayoutGrid,
  ListTree,
  Network,
  ServerCog,
  Settings,
} from "lucide-react";
import type { NavSection } from "../../types/telemetry";

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  hostname?: string;
  refreshMs: number;
  liveConnected: boolean;
}

export const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", shortcut: "1", icon: LayoutGrid },
  { id: "performance", label: "Performance", shortcut: "2", icon: Activity },
  { id: "processes", label: "Processes", shortcut: "3", icon: ListTree },
  { id: "storage", label: "Storage", shortcut: "4", icon: HardDrive },
  { id: "network", label: "Network", shortcut: "5", icon: Network },
  { id: "hardware", label: "Hardware", shortcut: "6", icon: Cpu },
  { id: "services", label: "Services", shortcut: "7", icon: ServerCog },
  { id: "games", label: "Arcade", shortcut: "8", icon: Gamepad2 },
  { id: "settings", label: "Settings", shortcut: "9", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  hostname,
  liveConnected,
}) => {
  const mainItems = NAV_ITEMS.slice(0, 8);
  const settingsItem = NAV_ITEMS[8];
  const SettingsIcon = settingsItem.icon;

  return (
    <aside
      className="w-[70px] shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col items-center justify-between py-4 select-none z-30"
      aria-label="Primary Navigation"
    >
      {/* Top Brand Mark */}
      <button
        type="button"
        onClick={() => onSelect("overview")}
        title="SIDZBOARD — System Intelligence"
        className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent hover:bg-accent/25 transition-colors"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
          <polyline
            points="2,14 6,14 8.5,8 11.5,17 14.5,6 17,13 19,11 22,11"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="6" r="2.2" fill="#F2F3EF" />
        </svg>
      </button>

      {/* Centered Floating Icon Rail */}
      <nav className="flex flex-col items-center gap-1.5 px-1.5 py-2 rounded-full bg-surface-primary border border-line">
        {mainItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              title={`${item.label} (${item.shortcut})`}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={`group relative w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                isActive
                  ? "bg-ink-primary text-ink-inverse shadow-sm"
                  : "text-ink-secondary hover:bg-surface-secondary hover:text-ink-primary"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-12 px-2.5 py-1 rounded-md bg-surface-elevated border border-line-strong text-[11px] font-medium text-ink-primary whitespace-nowrap shadow-lg z-50">
                {item.label}{" "}
                <span className="ml-1 font-mono text-[10px] text-ink-muted">
                  {item.shortcut}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Settings & Status */}
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => onSelect("settings")}
          title="Settings (8)"
          aria-label="Settings"
          aria-current={active === "settings" ? "page" : undefined}
          className={`group relative w-9 h-9 rounded-full flex items-center justify-center border transition-all ${
            active === "settings"
              ? "bg-ink-primary text-ink-inverse border-ink-primary"
              : "bg-surface-primary text-ink-secondary border-line hover:bg-surface-secondary hover:text-ink-primary"
          }`}
        >
          <SettingsIcon className="w-4 h-4" />
          <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-12 px-2.5 py-1 rounded-md bg-surface-elevated border border-line-strong text-[11px] font-medium text-ink-primary whitespace-nowrap shadow-lg z-50">
            Settings <span className="ml-1 font-mono text-[10px] text-ink-muted">9</span>
          </span>
        </button>

        <div
          className="flex flex-col items-center gap-0.5"
          title={`${hostname || "localhost"} — Built by aditeya-chelsea (${liveConnected ? "Live" : "Syncing"})`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              liveConnected ? "bg-status-ok" : "bg-status-warn"
            }`}
          />
          <span className="text-[9px] text-ink-muted tracking-wider">
            v1.0
          </span>
          <span className="text-[8px] text-accent/80 tracking-tight leading-none">
            aditeya
          </span>
        </div>
      </div>
    </aside>
  );
};
