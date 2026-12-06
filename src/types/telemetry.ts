export type NavSection =
  | "overview"
  | "performance"
  | "processes"
  | "storage"
  | "network"
  | "hardware"
  | "services"
  | "games"
  | "settings";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  level: "ok" | "warn" | "crit" | "info";
  timestampMs: number;
  read: boolean;
}

export interface SystemIdentity {
  hostname: string;
  distro: string;
  distroVersion: string;
  kernel: string;
  architecture: string;
  uptimeSeconds: number;
  cpuModel: string;
  cpuCoresLogical: number;
  cpuCoresPhysical: number;
  gpuModel: string | null;
  totalMemoryBytes: number;
  totalSwapBytes: number;
}

export interface CoreMetrics {
  coreId: number;
  usagePercent: number;
  frequencyMhz: number | null;
}

export interface CpuMetrics {
  usagePercent: number;
  averageFrequencyMhz: number | null;
  loadAvg1m: number;
  loadAvg5m: number;
  loadAvg15m: number;
  cores: CoreMetrics[];
  totalJiffies: number;
}

export interface MemoryMetrics {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  freeBytes: number;
  buffersBytes: number;
  cachedBytes: number;
  usagePercent: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
  swapFreeBytes: number;
  swapUsagePercent: number;
}

export interface GpuDeviceMetrics {
  index: number;
  name: string;
  vendor: string;
  driverVersion: string | null;
  utilizationPercent: number | null;
  memoryUsedMib: number | null;
  memoryTotalMib: number | null;
  temperatureCelsius: number | null;
  powerDrawWatts: number | null;
  powerLimitWatts: number | null;
  clockGraphicsMhz: number | null;
}

export interface GpuMetrics {
  available: boolean;
  source: string;
  gpus: GpuDeviceMetrics[];
  primaryUtilizationPercent: number | null;
  primaryTemperatureCelsius: number | null;
  primaryMemoryUsedMib: number | null;
  primaryMemoryTotalMib: number | null;
}

export interface TemperatureSensor {
  id: string;
  label: string;
  source: string;
  temperatureCelsius: number;
  maxCelsius: number | null;
  criticalCelsius: number | null;
  category: string;
}

export interface TemperatureMetrics {
  available: boolean;
  cpuCelsius: number | null;
  sensors: TemperatureSensor[];
}

export interface StorageMount {
  device: string;
  mountPoint: string;
  fsType: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  readOnly: boolean;
}

export interface BlockDeviceInfo {
  name: string;
  model: string | null;
  sizeBytes: number;
  rotational: boolean;
  transport: string;
  readBytesPerSec: number;
  writeBytesPerSec: number;
}

export interface StorageMetrics {
  mounts: StorageMount[];
  blockDevices: BlockDeviceInfo[];
  totalCapacityBytes: number;
  totalUsedBytes: number;
  totalReadBytesPerSec: number;
  totalWriteBytesPerSec: number;
}

export interface NetworkInterfaceMetrics {
  name: string;
  status: string;
  isLoopback: boolean;
  macAddress: string | null;
  mtu: number | null;
  linkSpeedMbps: number | null;
  ipv4Addresses: string[];
  ipv6Addresses: string[];
  rxBytesTotal: number;
  txBytesTotal: number;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  rxPackets: number;
  txPackets: number;
}

export interface NetworkMetrics {
  interfaces: NetworkInterfaceMetrics[];
  totalRxBytesPerSec: number;
  totalTxBytesPerSec: number;
  totalRxBytes: number;
  totalTxBytes: number;
}

export interface LiveTelemetrySnapshot {
  timestampMs: number;
  identity: SystemIdentity;
  cpu: CpuMetrics;
  memory: MemoryMetrics;
  gpu: GpuMetrics;
  temperatures: TemperatureMetrics;
  storage: StorageMetrics;
  network: NetworkMetrics;
}

export interface ProcessEntry {
  pid: number;
  ppid: number;
  name: string;
  command: string;
  user: string;
  state: string;
  cpuPercent: number;
  memoryBytes: number;
  memoryPercent: number;
  threads: number;
}

export interface ProcessSnapshot {
  processes: ProcessEntry[];
  totalCount: number;
  runningCount: number;
}

export interface BatteryInfo {
  name: string;
  present: boolean;
  status: string;
  capacityPercent: number | null;
  powerWatts: number | null;
  voltageVolts: number | null;
  healthPercent: number | null;
  cycleCount: number | null;
  technology: string | null;
  manufacturer: string | null;
  modelName: string | null;
}

export interface CpuHardwareDetails {
  model: string;
  vendor: string;
  logicalCores: number;
  physicalCores: number;
  architecture: string;
  cacheSizes: string[];
  virtualization: string | null;
}

export interface BoardInfo {
  productName: string | null;
  sysVendor: string | null;
  biosVersion: string | null;
  boardName: string | null;
}

export interface HardwareInventory {
  board: BoardInfo;
  cpu: CpuHardwareDetails;
  gpu: GpuMetrics;
  memoryTotalBytes: number;
  swapTotalBytes: number;
  storageDevices: BlockDeviceInfo[];
  batteries: BatteryInfo[];
  acOnline: boolean | null;
  thermals: TemperatureMetrics;
}

export interface ServiceEntry {
  unit: string;
  description: string;
  loadState: string;
  activeState: string;
  subState: string;
  unitFileState: string;
  scope: "system" | "user" | string;
}

export interface ServicesOverview {
  available: boolean;
  services: ServiceEntry[];
  message: string | null;
}

export interface HistoricalPoint {
  timestampMs: number;
  cpuPercent: number;
  memoryPercent: number;
  swapPercent: number;
  gpuPercent: number | null;
  cpuTempC: number | null;
  gpuTempC: number | null;
  netRxBps: number;
  netTxBps: number;
  diskReadBps: number;
  diskWriteBps: number;
  storageUsedPercent: number;
}

export interface DatabaseDiagnostics {
  healthy: boolean;
  path: string;
  sizeBytes: number;
  rowCount: number;
  oldestTimestampMs: number | null;
  newestTimestampMs: number | null;
  lastError: string | null;
}

export interface AppSettings {
  theme: "obsidian" | "warm-light";
  refreshIntervalMs: number;
  retentionDays: number;
  launchOnStartup: boolean;
  historyRecordingEnabled: boolean;
}

export interface AppDiagnostics {
  appName: string;
  version: string;
  arch: string;
  os: string;
  pid: number;
  waylandDisplay: string | null;
  x11Display: string | null;
  desktop: string | null;
}

