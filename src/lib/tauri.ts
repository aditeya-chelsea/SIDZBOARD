import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppDiagnostics,
  AppSettings,
  DatabaseDiagnostics,
  HardwareInventory,
  HistoricalPoint,
  LiveTelemetrySnapshot,
  ProcessSnapshot,
  ServicesOverview,
} from "../types/telemetry";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function fetchLiveTelemetry(): Promise<LiveTelemetrySnapshot> {
  return invoke<LiveTelemetrySnapshot>("get_live_telemetry");
}

export async function subscribeTelemetryTicks(
  onTick: (snapshot: LiveTelemetrySnapshot) => void
): Promise<UnlistenFn> {
  return listen<LiveTelemetrySnapshot>("telemetry://tick", (event) => {
    onTick(event.payload);
  });
}

export async function fetchProcesses(): Promise<ProcessSnapshot> {
  return invoke<ProcessSnapshot>("get_processes");
}

export async function terminateProcess(pid: number, force: boolean): Promise<void> {
  return invoke<void>("kill_process", { pid, force });
}

export async function fetchHardwareInventory(): Promise<HardwareInventory> {
  return invoke<HardwareInventory>("get_hardware_inventory");
}

export async function fetchServices(): Promise<ServicesOverview> {
  return invoke<ServicesOverview>("get_services");
}

export async function controlService(
  unit: string,
  action: "start" | "stop" | "restart",
  scope: "system" | "user" | string
): Promise<string> {
  return invoke<string>("perform_service_action", { unit, action, scope });
}

export async function fetchHistory(
  rangeMinutes: number,
  maxPoints = 240
): Promise<HistoricalPoint[]> {
  return invoke<HistoricalPoint[]>("get_history", {
    rangeMinutes,
    maxPoints,
  });
}

export async function fetchDatabaseDiagnostics(): Promise<DatabaseDiagnostics> {
  return invoke<DatabaseDiagnostics>("get_database_diagnostics");
}

export async function clearHistoryDatabase(): Promise<void> {
  return invoke<void>("clear_history_database");
}

export async function fetchSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  return invoke<AppSettings>("save_settings", { settings });
}

export async function fetchAppDiagnostics(): Promise<AppDiagnostics> {
  return invoke<AppDiagnostics>("get_app_diagnostics");
}

export async function saveExportFile(
  filename: string,
  bytes: Uint8Array
): Promise<string> {
  return invoke<string>("save_export_file", {
    filename,
    data: Array.from(bytes),
  });
}

