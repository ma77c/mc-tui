# mc-tui

A GUI pretending to be a TUI. mc-tui is a desktop workspace for agentic development: a grid of live terminal panes running Claude Code sessions and shells side by side, wrapped in clean, modern app chrome.

Built with [Tauri v2](https://tauri.app) (Rust) and React + TypeScript, with [xterm.js](https://xtermjs.org) rendering real PTY sessions.

> Early development. Expect things to change quickly.

## Features

- Live terminal panes backed by real PTYs
- Claude Code panes and shell panes
- Auto layout: 1 pane fills the window, 2 split side by side, 3+ flow into a two-column grid
- Collapsible sidebar with a todo list

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+N` | New Claude pane |
| `Ctrl+Shift+T` | New shell pane |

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

mc-tui stores nothing user-specific in the repo. Shell panes use your `$SHELL`, and Claude panes use your existing Claude Code setup. Planned user settings will live in `~/.config/mc-tui/`, outside the repo.

## Project layout

```
src/          React frontend (components, styles)
src-tauri/    Rust backend (PTY management, Tauri commands)
```
