use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const APP_DIR: &str = "mc-tui";

/// User settings, edited by hand or from the settings panel. Lives at
/// `<config dir>/mc-tui/config.json` (`~/.config/mc-tui/config.json` on Linux).
#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    /// Directory new panes open in. Supports a leading `~`. Unset means home.
    pub default_directory: Option<String>,
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(APP_DIR).join("config.json"))
}

/// Session state (panes, todos, layout), rewritten on every change so a crash or
/// restart comes back where it left off. Lives in the data dir, not config.
fn state_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(APP_DIR).join("state.json"))
}

/// Where a Claude pane's SessionStart hook reports its current session, so
/// mc-tui notices `/resume` and `/clear`. Files are removed when their pane
/// closes, and the folder is emptied at startup in case of a crash.
fn pane_sessions_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(APP_DIR).join("pane-sessions"))
}

pub fn pane_session_path(app: &AppHandle, pty_id: &str) -> Result<PathBuf, String> {
    let dir = pane_sessions_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{pty_id}.json")))
}

pub fn clear_pane_sessions(app: &AppHandle) {
    if let Ok(dir) = pane_sessions_dir(app) {
        let _ = fs::remove_dir_all(dir);
    }
}

/// The parts mc-tui uses of the hook input Claude last passed to a pane's hooks.
pub struct HookReport {
    pub session_id: String,
    pub event: String,
    pub permission_mode: Option<String>,
    pub notification_type: Option<String>,
}

pub fn read_pane_session(path: &Path) -> Option<HookReport> {
    let text = fs::read_to_string(path).ok()?;
    let value: serde_json::Value = serde_json::from_str(&text).ok()?;
    let field = |name: &str| value.get(name).and_then(|v| v.as_str()).map(str::to_owned);
    Some(HookReport {
        session_id: field("session_id")?,
        event: field("hook_event_name").unwrap_or_default(),
        permission_mode: field("permission_mode"),
        notification_type: field("notification_type"),
    })
}

pub fn load_config(app: &AppHandle) -> Config {
    config_path(app)
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_config(app: &AppHandle, config: &Config) -> Result<(), String> {
    if let Some(dir) = &config.default_directory {
        let resolved = expand_home(app, dir);
        if !resolved.is_dir() {
            return Err(format!("Directory not found: {}", resolved.display()));
        }
    }
    write_json(&config_path(app)?, config)
}

pub fn load_state(app: &AppHandle) -> Option<serde_json::Value> {
    let text = fs::read_to_string(state_path(app).ok()?).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn save_state(app: &AppHandle, state: &serde_json::Value) -> Result<(), String> {
    write_json(&state_path(app)?, state)
}

/// Picks the working directory for a pane: the one it asked for (a restored pane),
/// else the configured default, else home. Anything that no longer exists is skipped.
pub fn resolve_cwd(app: &AppHandle, requested: Option<&str>) -> PathBuf {
    let home = app.path().home_dir().unwrap_or_else(|_| PathBuf::from("/"));
    let configured = load_config(app).default_directory;
    [requested.map(str::to_owned), configured]
        .into_iter()
        .flatten()
        .map(|d| expand_home(app, &d))
        .find(|p| p.is_dir())
        .unwrap_or(home)
}

/// True if Claude Code has a saved transcript for this session id.
pub fn claude_session_exists(app: &AppHandle, session_id: &str) -> bool {
    let base = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| app.path().home_dir().ok().map(|h| h.join(".claude")));
    let Some(projects) = base.map(|b| b.join("projects")) else {
        return false;
    };
    let file = format!("{session_id}.jsonl");
    fs::read_dir(projects)
        .into_iter()
        .flatten()
        .flatten()
        .any(|entry| entry.path().join(&file).is_file())
}

fn expand_home(app: &AppHandle, dir: &str) -> PathBuf {
    let home = app.path().home_dir().ok();
    match (dir.strip_prefix('~'), home) {
        (Some(rest), Some(home)) if rest.is_empty() || rest.starts_with('/') => {
            home.join(rest.trim_start_matches('/'))
        }
        _ => PathBuf::from(dir),
    }
}

// Write to a temp file and rename, so a crash mid-write never leaves a truncated file.
fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}
