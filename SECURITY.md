# Security Policy & Architecture

**SIDZBOARD** is designed as a least-privilege, offline-first Linux desktop application by **aditeya-chelsea**.

## Implemented Security Controls

1. **No Arbitrary Shell Execution**
   - The frontend communicates only through narrowly typed Tauri IPC commands defined in `src-tauri/src/lib.rs`.
   - External tools (`/usr/bin/nvidia-smi`, `/usr/bin/systemctl`, `/usr/bin/pkexec`) are invoked directly via `tokio::process::Command` using trusted absolute paths—never through `sh -c` or `$PATH` search.

2. **Validated Service & Process Controls**
   - Systemd unit names are validated against a strict character allowlist (`[a-zA-Z0-9-_.:@]`, `.service` suffix, no `..`, no leading `-`) and passed after `--`.
   - System-level unit actions (`start`, `stop`, `restart`) invoke PolicyKit (`pkexec`) cleanly so SIDZBOARD never runs as root.
   - Process signaling (`libc::kill`) rejects PID `0`, `init` (PID `1`), SIDZBOARD's own PID, and out-of-range PIDs (`> 4_194_304`) to prevent signed `pid_t` wraparound (`-1`).

3. **Safe Local Persistence & File Exports**
   - Historical telemetry is stored in `~/.local/share/sidzboard/sidzboard.db` inside a `0700` directory.
   - PDF and CSV exports validate filenames strictly (no path separators or `..`), refuse symlinks, and write files with `0600` permissions inside `~/Downloads`.
   - Settings and XDG autostart files also refuse symlink targets.

4. **Strict WebView CSP & Dependency Hygiene**
   - Bundled fonts (`Playfair Display`), icons, and 3D assets load locally (`default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`).
   - Production runtime npm dependencies (`npm audit --omit=dev`) have 0 known vulnerabilities.

## Reporting a Vulnerability

If you discover a security issue, please open a private security advisory or contact **aditeya-chelsea** via GitHub rather than posting exploit details publicly.

