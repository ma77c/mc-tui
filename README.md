# mc-tui

A GUI pretending to be a TUI. mc-tui is a desktop workspace for agentic development: a grid of live terminal panes running Claude Code sessions and shells side by side, wrapped in clean, modern app chrome.

Built with [Tauri v2](https://tauri.app) (Rust) and React + TypeScript, with [xterm.js](https://xtermjs.org) rendering real PTY sessions.

> Early development. Expect things to change quickly.

## Features

- Live terminal panes backed by real PTYs
- Claude Code panes and shell panes
- Live status for each Claude pane: **working** (pulsing orange dot), **needs you** (red, for a permission prompt or question), and **done** (green, a turn that finished while you were looking elsewhere). The top bar counts panes working and waiting, and you get a desktop notification when a pane out of view finishes or needs you.
- Auto layout: 1 pane fills the window, 2 split side by side, 3+ flow into a two-column grid
- Picks up where you left off: panes, Claude conversations, todos, font size, and window position are restored on restart
- Collapsible sidebar with a todo list

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+N` | New Claude pane |
| `Ctrl+Shift+T` | New shell pane |
| `Ctrl+Shift+W` | Close the focused pane |
| `Ctrl+Shift+Enter` | Zoom the focused pane to fill the grid, or unzoom |
| `Ctrl+Shift+M` | Minimize the focused pane to the bottom bar |
| `Ctrl+←` `Ctrl+→` `Ctrl+↑` `Ctrl+↓` | Focus the pane in that direction |
| `Ctrl+=` / `Ctrl+-` | Larger / smaller terminal font |
| `Ctrl+0` | Reset font size |
| `Ctrl+Shift+=` / `Ctrl+Shift+-` | Larger / smaller interface (top bar, pane headers, bottom bar) |
| `Ctrl+Shift+0` | Reset interface size |
| `Ctrl+Shift+L` | Switch between light and dark mode (also the sun/moon button in the top bar) |

Both sizes can also be changed or reset with the buttons in the gear menu.

Each pane's header also has minimize, zoom, and close buttons, and double-clicking the header toggles zoom. Minimized panes appear as pills in a bar at the bottom, with their live status; click one to bring it back. Minimized and zoomed-out panes keep running.

`exit` in a shell or `/exit` in Claude closes the pane. If a pane's program crashes or fails to start, the pane stays open so you can read the error: press Enter to restart it, or `Ctrl+Shift+W` to close it.

## Requirements

- [Node.js](https://nodejs.org) 20+
- [Rust](https://rustup.rs) (stable)
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) on your `PATH` for Claude panes
- Tauri system dependencies for your OS: see [Tauri prerequisites](https://tauri.app/start/prerequisites/)

On Ubuntu/Debian:

```bash
sudo apt install pkg-config libglib2.0-dev libjavascriptcoregtk-4.1-dev libsoup-3.0-dev libwebkit2gtk-4.1-dev
```

## Getting started

```bash
git clone https://github.com/ma77c/mc-tui.git
cd mc-tui
npm install
npm run tauri dev
```

The first build compiles the Rust dependencies and takes a few minutes. Later builds are fast, and frontend changes hot-reload.

## Configuration

mc-tui stores nothing user-specific in the repo. Shell panes use your `$SHELL`, and Claude panes use your existing Claude Code setup.

Settings live in `~/.config/mc-tui/config.json` (your OS's config directory on macOS and Windows). Edit it from the gear icon in the top bar, or by hand:

```json
{
  "defaultDirectory": "~/projects"
}
```

| Key | Meaning |
|---|---|
| `defaultDirectory` | Where new Claude and shell panes start. Supports `~`. Defaults to your home directory. |

## Session restore

Open panes, todos, font size, interface size, and light/dark mode are saved to `~/.local/share/mc-tui/state.json` whenever they change, so closing, restarting, or a crash brings everything back. Each Claude pane is tied to its own Claude Code session and reopens with `claude --resume`. If you switch sessions inside a pane (`/resume`, `/clear`), the pane follows, and it also comes back in the permission mode it was last in (manual, auto, plan, and so on; bypass mode is never restored automatically). mc-tui learns both through hooks it adds with `--settings`, so your own Claude settings are untouched. Shell panes come back as fresh shells in the same directory; their scrollback isn't kept.

## Project layout

```
src/          React frontend (components, styles)
src-tauri/    Rust backend (PTY management, Tauri commands)
```
