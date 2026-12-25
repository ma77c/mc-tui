# mc-tui

A GUI pretending to be a TUI: a desktop agentic development environment built with Tauri v2. The goal is a dynamic, terminal-first workspace of live panes (Claude sessions, shells) with modern web-app chrome.

## Public repo rules
- This repo is public (github.com/ma77c/mc-tui). Never commit personal details: names, emails, home paths, tokens, machine-specific settings.
- Anything user-specific belongs in user config outside the repo (planned: `~/.config/mc-tui/`), with a committed `*.example` template when a setting needs documenting.
- Keep it portable: a fresh clone plus the README setup steps must run on any machine.

## Stack
- **Frontend**: React + TypeScript + Vite
- **Backend**: Rust (Tauri v2)
- **Terminal**: xterm.js + portable-pty
- **Layout**: CSS grid (1 pane full, 2 split, 3+ two-column rows)

## Dev commands
- `npm install` — install frontend deps
- `npm run tauri dev` — run in dev mode (hot reload)
- `npm run tauri build` — production build
- `cargo check` (in src-tauri/) — check Rust compilation

## Architecture
- `src/` — React frontend (components, styles)
- `src-tauri/` — Rust backend (PTY management, Tauri commands)
- Each terminal pane spawns a real PTY via the Rust backend; output streams to the frontend as `pty-output-<id>` Tauri events
- Frontend calls the backend through Tauri's invoke API; event permissions live in `src-tauri/capabilities/default.json`
