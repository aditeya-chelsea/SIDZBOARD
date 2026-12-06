import React from "react";
import type {
  AppNotification,
  LiveTelemetrySnapshot,
  NavSection,
} from "../../types/telemetry";
import { NigeshwarBabaChat } from "../chat/NigeshwarBabaChat";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

interface AppShellProps {
  section: NavSection;
  onSelectSection: (s: NavSection) => void;
  snapshot: LiveTelemetrySnapshot | null;
  refreshMs: number;
  liveConnected: boolean;
  onRefresh: () => void;
  refreshing?: boolean;
  notifications: AppNotification[];
  toasts: AppNotification[];
  onDismissToast: (id: string) => void;
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  onExportPdf: () => void;
  onExportCsv: () => void;
  exporting: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  section,
  onSelectSection,
  snapshot,
  refreshMs,
  liveConnected,
  onRefresh,
  refreshing,
  notifications,
  toasts,
  onDismissToast,
  onMarkAllRead,
  onClearNotifications,
  onExportPdf,
  onExportCsv,
  exporting,
  children,
}) => {
  return (
    <div className="h-screen w-screen flex overflow-hidden bg-canvas text-ink-primary">
      <Sidebar
        active={section}
        onSelect={onSelectSection}
        hostname={snapshot?.identity.hostname}
        refreshMs={refreshMs}
        liveConnected={liveConnected}
      />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <TopBar
          section={section}
          onSelectSection={onSelectSection}
          snapshot={snapshot}
          onRefresh={onRefresh}
          refreshing={refreshing}
          liveConnected={liveConnected}
          notifications={notifications}
          toasts={toasts}
          onDismissToast={onDismissToast}
          onMarkAllRead={onMarkAllRead}
          onClearNotifications={onClearNotifications}
          onExportPdf={onExportPdf}
          onExportCsv={onExportCsv}
          exporting={exporting}
        />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div key={section} className="max-w-[1440px] mx-auto animate-page-enter pb-16">
            {children}
            <footer className="mt-8 pt-3 border-t border-line-subtle flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
              <span>SIDZBOARD · Native Linux System Intelligence</span>
              <span className="font-medium text-ink-secondary">
                Watermark · Crafted by <span className="text-accent">aditeya-chelsea</span>
              </span>
            </footer>
          </div>
        </main>
      </div>

      <NigeshwarBabaChat
        snapshot={snapshot}
        onNavigate={onSelectSection}
        onExportPdf={onExportPdf}
        onExportCsv={onExportCsv}
      />
    </div>
  );
};
