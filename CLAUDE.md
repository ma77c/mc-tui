# mc-tui

A GUI pretending to be a TUI. Desktop agentic development environment built with Tauri v2.

## Stack
- **Frontend**: React + TypeScript + Vite
- **Backend**: Rust (Tauri v2)
- **Terminal**: xterm.js + portable-pty
- **Layout**: allotment (split panes)

## Dev commands
- `npm install` — install frontend deps
- `npm run tauri dev` — run in dev mode (hot reload)
- `npm run tauri build` — production build
- `cargo check` (in src-tauri/) — check Rust compilation

## Architecture
- `src/` — React frontend (components, styles)
- `src-tauri/` — Rust backend (PTY management, Tauri commands)
- Each terminal pane spawns a real PTY via the Rust backend
- Frontend communicates with backend via Tauri's invoke API
