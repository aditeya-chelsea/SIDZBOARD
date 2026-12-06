<p align="center">
  <img src="src-tauri/icons/icon.png" alt="SIDZBOARD Logo" width="110" />
</p>

<h1 align="center">SIDZBOARD</h1>

<p align="center">
  <strong>Native Linux System Intelligence Centre</strong><br/>
  Live kernel telemetry, interactive 3D hardware cutaway, SQLite historical intelligence, offline assistant <em>Nigeshwar Baba</em>, PDF/CSV reporting, and interactive mini-games.<br/>
  Crafted by <strong>aditeya-chelsea</strong>
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Platform-Linux%20(Pop!__OS%20%2F%20Ubuntu)-20211F?style=flat-square&logo=linux&logoColor=D8F275" />
  <img alt="Shell" src="https://img.shields.io/badge/Shell-Tauri%202-20211F?style=flat-square&logo=tauri&logoColor=D8F275" />
  <img alt="Backend" src="https://img.shields.io/badge/Backend-Rust-20211F?style=flat-square&logo=rust&logoColor=E59A3C" />
  <img alt="Frontend" src="https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-20211F?style=flat-square&logo=react&logoColor=61DAFB" />
  <img alt="3D Engine" src="https://img.shields.io/badge/3D%20View-Three.js-20211F?style=flat-square&logo=threedotjs&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-20211F?style=flat-square" />
</p>

---

## Overview

**SIDZBOARD** is a local-first native Linux desktop application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **Three.js**. Designed for Pop!\_OS and Ubuntu-based distributions, it reads live telemetry directly from Linux `/proc`, `/sys`, `statvfs`, `getifaddrs`, `systemd`, and `nvidia-smi` without running as root or requiring a background web server.

### Key Capabilities

- **Interactive 3D Laptop Hardware Cutaway**: Orbitable Three.js matte-obsidian laptop chassis with translucent cutaway deck toggle, spinning cooling fans driven by live temperature, live telemetry display texture, and clickable hardware bays (`CPU-DIE`, `GPU-CORE`, `RAM-DIMM`, `NVME-0`, `THERM-SYS`, `NET / IO`).
- **Custom Telemetry Instrumentation**: Radial speedometer CPU gauge, animated liquid-wave RAM tank gauge, gradient area charts, and segmented thermal/storage bars rendered in offline-bundled **Playfair Display**.
- **Nigeshwar Baba (Offline System Sage)**:
  <img src="src/assets/nigeshwar-baba.png" alt="Nigeshwar Baba" width="32" align="absmiddle" /> Built-in local assistant that queries live CPU, thermals, RTX GPU, battery health, processes, storage, network, and systemd units—and can trigger PDF/CSV exports directly.
- **Full System Modules**:
  - **Overview**: Machine identity, live gauges, 3D hardware cutaway, and threshold notices.
  - **Performance**: Per-core utilization & frequencies, RAM/swap breakdown, GPU compute/VRAM/power, and `hwmon` thermal sensor array.
  - **Processes**: Searchable, sortable `/proc` process manager with confirmed `SIGTERM` termination.
  - **Storage**: Persistent filesystem mounts, physical NVMe/SATA drives, and live `/proc/diskstats` throughput.
  - **Network**: Interface link states, private IPv4/IPv6 addresses, and `/proc/net/dev` Tx/Rx history.
  - **Hardware**: DMI vendor/BIOS info, CPU cache topology, GPU adapters, and `/sys/class/power_supply` battery telemetry.
  - **Services**: System and user `systemd` supervision with PolicyKit (`pkexec`) authenticated controls.
  - **Arcade**: Interactive mini-games (*Kernel Snake*, *Reflex Calibration*, and *Bus Sequencer*).
  - **Settings & Diagnostics**: Theme switcher (`Obsidian Dark` / `Warm Light`), sampling interval, XDG autostart, SQLite retention, and runtime diagnostics.
- **Notifications & One-Click Export**: Live toast alerts and notification history plus full **PDF** and **CSV** report export (system, hardware, battery, thermals, drives, network, processes, services) saved to `~/Downloads/`.
- **Local Historical Intelligence**: Embedded SQLite store (`~/.local/share/sidzboard/sidzboard.db`) with schema migrations, indexed timestamps, and automatic retention pruning.

---

## Languages & Tech Stack

| Layer | Technologies & Languages |
| :--- | :--- |
| **Desktop Shell & IPC** | Tauri 2 (`src-tauri/`) |
| **Backend & Systems Telemetry** | **Rust** (`tokio`, `libc`, `rusqlite` bundled SQLite, `serde`, `thiserror`) |
| **Frontend UI** | **TypeScript**, **React 18**, **Tailwind CSS**, **Playfair Display** (offline `@fontsource`) |
| **3D Visualization & Charts** | **Three.js**, **Recharts**, **Lucide Icons** |
| **Reporting & Export** | **jsPDF** + validated Rust file writer |

---

## Project Structure

```text
SIDZBOARD/
├── src/
│   ├── assets/nigeshwar-baba.png        # Nigeshwar Baba assistant emblem
│   ├── components/
│   │   ├── charts/TelemetryChart.tsx    # Gradient area charts
│   │   ├── chat/NigeshwarBabaChat.tsx   # Offline system intelligence chatbot
│   │   ├── gauges/                      # Speedometer & animated Liquid gauges
│   │   ├── layout/                      # Floating rail Sidebar, TopBar, AppShell
│   │   ├── three/LaptopCutaway3D.tsx    # Interactive Three.js 3D laptop cutaway
│   │   └── ui/                          # ConfirmDialog, NotificationCenter, badges
│   ├── lib/                             # Tauri IPC wrappers, formatters, PDF/CSV export
│   └── pages/                           # Overview, Performance, Processes, Storage,
│                                        # Network, Hardware, Services, Arcade, Settings
└── src-tauri/
    ├── icons/                           # Application icons (SVG + PNG sizes)
    ├── capabilities/default.json        # Tauri window capabilities
    ├── sidzboard.desktop.hbs            # Linux .desktop menu template
    ├── tauri.conf.json                  # Bundle, CSP, and .deb metadata
    └── src/                             # Modular Rust telemetry & SQLite backend
```

---

## Installation (`.deb` Package)

Target OS: **Pop!\_OS 24.04 LTS / Ubuntu 22.04+ (`amd64`)**

### Install from `.deb`

```bash
sudo dpkg -i sidzboard_1.0.0_amd64.deb
```

If `dpkg` reports missing runtime libraries, resolve them with:

```bash
sudo apt-get install -f
```

Launch **SIDZBOARD** directly from your Linux application menu or run `sidzboard` in a terminal.

### Uninstall

```bash
sudo dpkg -r sidzboard
```

---

## Building from Source

### Prerequisites (Pop!\_OS / Ubuntu)

- **Node.js** `18+` and `npm`
- **Rust** (`rustup` stable toolchain)
- System build dependencies:

```bash
sudo apt update && sudo apt install -y \
  build-essential \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libxdo-dev \
  libssl-dev \
  librsvg2-dev \
  libayatana-appindicator3-dev
```

### Build & Test

```bash
# 1. Install frontend packages
npm install

# 2. Build & type-check frontend
npm run build

# 3. Run Rust backend unit tests
cargo test --manifest-path src-tauri/Cargo.toml

# 4. Build native release binary & .deb package
npm run tauri build
```

The generated Debian package is output at:
`src-tauri/target/release/bundle/deb/sidzboard_1.0.0_amd64.deb`

---

## Security Highlights

See [SECURITY.md](SECURITY.md) for full details. SIDZBOARD never runs as root, uses strict input validation and absolute binary paths for external tools, guards PID signaling against signed wraparound, refuses symlink overwrites on exports/config, and enforces a strict `default-src 'self'` WebView CSP.

---

<p align="center">
  <strong>SIDZBOARD</strong> · Built and watermarked by <strong>aditeya-chelsea</strong> · Licensed under <a href="LICENSE">MIT</a>
</p>

