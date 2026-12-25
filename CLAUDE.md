# mc-tui

A GUI pretending to be a TUI: a desktop agentic development environment built with Tauri v2. The goal is a dynamic, terminal-first workspace of live panes (Claude sessions, shells) with modern web-app chrome.

## Public repo rules
- This repo is public (github.com/ma77c/mc-tui). Never commit personal details: names, emails, home paths, tokens, machine-specific settings.
- Anything user-specific belongs in user config outside the repo (`~/.config/mc-tui/`), with a committed `*.example` template when a setting needs documenting.
- Keep it portable: a fresh clone plus the README setup steps must run on any machine.

## Stack
- **Frontend**: React + TypeScript + Vite
- **Backend**: Rust (Tauri v2)
- **Terminal**: xterm.js + portable-pty
- **Layout**: CSS grid (1 pane full, 2 split, 3+ two-column rows) over the visible panes (`visiblePanes` in `App.tsx`: not minimized, or only the zoomed one). Hidden panes stay mounted with `display: none`, because unmounting a `TerminalPane` ends its process. Minimized panes are pills in `MinimizedBar`.

## Dev commands
- `npm install` — install frontend deps
- `npm run tauri dev` — run in dev mode (hot reload)
- `npm run tauri build` — production build
- `cargo check` (in src-tauri/) — check Rust compilation

## Architecture
- `src/` — React frontend (components, styles)
- `src-tauri/` — Rust backend (PTY management, Tauri commands)
- Each terminal pane spawns a real PTY via `spawn_pane`. The frontend picks the PTY id and subscribes to `pty-output-<id>` and `pty-exit-<id>` before spawning. Closing a pane or quitting kills its process, and a process that exits on its own (`exit`, `/exit`) closes its pane. `pty-exit-<id>` carries the exit code: a Claude pane closes only on 0, and a shell pane closes unless it died within 2 s of starting (`closesPane` in `TerminalPane.tsx`). Otherwise the pane stays, and Enter restarts the process.
- Pane headers show the title the program sets (OSC 0/2, stored as `termTitle`), falling back to `title`, followed by a small Claude/Shell tag.
- Claude panes get a session UUID at creation: first launch `claude --session-id <id>`, later launches `claude --resume <id>` once a transcript exists.
- Claude panes also get `--settings` with SessionStart, UserPromptSubmit and Stop hooks (`CLAUDE_PANE_SETTINGS` in `lib.rs`) that write their input to `$MC_TUI_SESSION_FILE` (`<data dir>/mc-tui/pane-sessions/<pty id>.json`). A thread polls it and emits `pty-session-<id>` with the session id and permission mode, and the frontend saves them on the pane. So `/resume` and `/clear` inside a pane survive a restart, and the pane reopens with `--permission-mode` (`permission_mode_arg`; bypass mode is never restored). The same report drives pane activity (`activity_for`: busy, waiting, idle). `App.tsx` (`reportActivity`) turns idle out of view into "done" and sends notifications; Claude's title glyph (spinner vs `✳`) only clears a stale busy, since Esc sends no Stop. A resumed Claude session otherwise starts in the user's default mode, not the one it was in.
- `src-tauri/src/storage.rs`: user config (`<config dir>/mc-tui/config.json`) and session state (`<data dir>/mc-tui/state.json`). `App.tsx` saves state on every change.
- App shortcuts are handled in a capture-phase keydown listener in `App.tsx` so xterm doesn't swallow them.
- Frontend calls the backend through Tauri's invoke API; permissions live in `src-tauri/capabilities/default.json`
