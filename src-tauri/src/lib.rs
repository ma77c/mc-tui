mod pty;
mod storage;

use pty::PtyManager;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use storage::Config;
use tauri::{AppHandle, Emitter, Manager, State};

struct AppState {
    pty_manager: Mutex<PtyManager>,
}

#[derive(Serialize)]
struct SpawnedPane {
    id: String,
    cwd: String,
}

/// Hook events whose input Claude panes report to `$MC_TUI_SESSION_FILE`.
/// All carry the session id; UserPromptSubmit, the tool events and Stop also
/// carry `permission_mode`; together they say whether Claude is busy, waiting
/// for the user, or idle (see `activity_for`).
const REPORTED_HOOK_EVENTS: [&str; 7] = [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "PermissionRequest",
    "Notification",
    "Stop",
];

/// Extra settings for Claude panes: one hook per reported event, each writing
/// its input to `$MC_TUI_SESSION_FILE` (atomically, so the watcher never reads
/// half a file). `--settings` adds to the user's own settings; it doesn't
/// replace them.
fn claude_pane_settings() -> String {
    let hook = serde_json::json!([{ "hooks": [{
        "type": "command",
        "command": r#"cat > "$MC_TUI_SESSION_FILE.tmp" && mv "$MC_TUI_SESSION_FILE.tmp" "$MC_TUI_SESSION_FILE""#,
    }]}]);
    let hooks: serde_json::Map<String, serde_json::Value> = REPORTED_HOOK_EVENTS
        .iter()
        .map(|event| (event.to_string(), hook.clone()))
        .collect();
    serde_json::json!({ "hooks": hooks }).to_string()
}

/// What a Claude pane is doing, from the last hook event it reported. None for
/// events that don't change it (other notifications, such as idle reminders).
fn activity_for(event: &str, notification_type: Option<&str>) -> Option<&'static str> {
    match event {
        "UserPromptSubmit" | "PreToolUse" | "PostToolUse" => Some("busy"),
        "PermissionRequest" => Some("waiting"),
        "Notification" => match notification_type {
            Some("permission_prompt") | Some("elicitation_dialog") => Some("waiting"),
            _ => None,
        },
        "Stop" | "SessionStart" => Some("idle"),
        _ => None,
    }
}

/// The `--permission-mode` value that restores a mode a hook reported. Hooks
/// call manual mode "default". Bypass mode is never restored on its own: a
/// restart shouldn't silently turn off every permission check.
fn permission_mode_arg(mode: &str) -> Option<&'static str> {
    match mode {
        "default" | "manual" => Some("manual"),
        "acceptEdits" => Some("acceptEdits"),
        "auto" => Some("auto"),
        "dontAsk" => Some("dontAsk"),
        "plan" => Some("plan"),
        _ => None,
    }
}

/// Payload of `pty-session-<id>`.
#[derive(Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct PaneSession {
    session_id: String,
    permission_mode: Option<String>,
    /// "busy", "waiting" or "idle".
    activity: Option<String>,
}

fn is_uuid(s: &str) -> bool {
    s.len() == 36 && s.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
}

/// Starts a pane's process. The caller picks `pty_id` and subscribes to its
/// `pty-output-<id>` and `pty-exit-<id>` events first, so none are missed.
/// Claude panes carry a session id so a restored pane resumes its conversation;
/// the first launch creates the session under that id.
#[tauri::command]
fn spawn_pane(
    state: State<AppState>,
    app: AppHandle,
    pty_id: String,
    kind: String,
    cwd: Option<String>,
    session_id: Option<String>,
    permission_mode: Option<String>,
    cols: u16,
    rows: u16,
) -> Result<SpawnedPane, String> {
    if !is_uuid(&pty_id) {
        return Err("pty_id must be a UUID".into());
    }
    let dir = storage::resolve_cwd(&app, cwd.as_deref());

    let mut env: Vec<(String, String)> = vec![];
    let mut session_file: Option<PathBuf> = None;

    let (program, args) = match kind.as_str() {
        "claude" => {
            let mut args: Vec<String> = match session_id.filter(|id| is_uuid(id)) {
                Some(id) if storage::claude_session_exists(&app, &id) => {
                    vec!["--resume".into(), id]
                }
                Some(id) => vec!["--session-id".into(), id],
                None => vec![],
            };
            if let Some(mode) = permission_mode.as_deref().and_then(permission_mode_arg) {
                args.extend(["--permission-mode".into(), mode.into()]);
            }
            let file = storage::pane_session_path(&app, &pty_id)?;
            args.extend(["--settings".into(), claude_pane_settings()]);
            env.push((
                "MC_TUI_SESSION_FILE".into(),
                file.to_string_lossy().into_owned(),
            ));
            session_file = Some(file);
            ("claude".to_string(), args)
        }
        "shell" => (
            std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string()),
            vec![],
        ),
        other => return Err(format!("Unknown pane kind: {other}")),
    };

    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    let id = manager
        .spawn(pty_id, &program, &args, &env, &dir, cols, rows, app.clone())
        .map_err(|e| e.to_string())?;
    drop(manager);
    if let Some(file) = session_file {
        watch_session_file(app, id.clone(), file);
    }
    Ok(SpawnedPane {
        id,
        cwd: dir.to_string_lossy().into_owned(),
    })
}

/// Polls a Claude pane's hook report and emits `pty-session-<id>` with the
/// session id, permission mode and activity whenever any of them changes. Stops, and removes the file, once the pane's
/// PTY is closed.
fn watch_session_file(app: AppHandle, pty_id: String, file: PathBuf) {
    std::thread::spawn(move || {
        let mut last: Option<PaneSession> = None;
        loop {
            std::thread::sleep(Duration::from_millis(500));
            let alive = app
                .state::<AppState>()
                .pty_manager
                .lock()
                .map(|m| m.contains(&pty_id))
                .unwrap_or(false);
            if !alive {
                break;
            }
            if let Some(report) = storage::read_pane_session(&file) {
                // Not every event carries every field; keep the last one seen.
                let permission_mode = report
                    .permission_mode
                    .or_else(|| last.as_ref().and_then(|l| l.permission_mode.clone()));
                let activity = activity_for(&report.event, report.notification_type.as_deref())
                    .map(str::to_owned)
                    .or_else(|| last.as_ref().and_then(|l| l.activity.clone()));
                let current = PaneSession {
                    session_id: report.session_id,
                    permission_mode,
                    activity,
                };
                if is_uuid(&current.session_id) && last.as_ref() != Some(&current) {
                    let _ = app.emit(&format!("pty-session-{pty_id}"), &current);
                    last = Some(current);
                }
            }
        }
        let _ = std::fs::remove_file(&file);
    });
}

#[tauri::command]
fn write_pty(state: State<AppState>, id: String, data: String) -> Result<(), String> {
    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    manager
        .write(&id, data.as_bytes())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn resize_pty(state: State<AppState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    manager.resize(&id, cols, rows).map_err(|e| e.to_string())
}

#[tauri::command]
fn close_pty(state: State<AppState>, id: String) -> Result<(), String> {
    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    manager.close(&id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_config(app: AppHandle) -> Config {
    storage::load_config(&app)
}

#[tauri::command]
fn set_config(app: AppHandle, config: Config) -> Result<(), String> {
    storage::save_config(&app, &config)
}

#[tauri::command]
fn load_state(app: AppHandle) -> Option<serde_json::Value> {
    storage::load_state(&app)
}

#[tauri::command]
fn save_state(app: AppHandle, state: serde_json::Value) -> Result<(), String> {
    storage::save_state(&app, &state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            storage::clear_pane_sessions(app.handle());
            Ok(())
        })
        .manage(AppState {
            pty_manager: Mutex::new(PtyManager::new()),
        })
        .invoke_handler(tauri::generate_handler![
            spawn_pane, write_pty, resize_pty, close_pty, get_config, set_config, load_state,
            save_state,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Ok(mut manager) = app.state::<AppState>().pty_manager.lock() {
                    manager.close_all();
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pane_settings_are_valid_json_with_all_hooks() {
        let value: serde_json::Value = serde_json::from_str(&claude_pane_settings()).unwrap();
        for event in REPORTED_HOOK_EVENTS {
            let command = value["hooks"][event][0]["hooks"][0]["command"]
                .as_str()
                .unwrap();
            assert!(command.contains("$MC_TUI_SESSION_FILE"), "{event}");
        }
    }

    #[test]
    fn hook_events_map_to_activity() {
        assert_eq!(activity_for("UserPromptSubmit", None), Some("busy"));
        assert_eq!(activity_for("PostToolUse", None), Some("busy"));
        assert_eq!(activity_for("PermissionRequest", None), Some("waiting"));
        assert_eq!(
            activity_for("Notification", Some("permission_prompt")),
            Some("waiting")
        );
        assert_eq!(activity_for("Notification", Some("idle_prompt")), None);
        assert_eq!(activity_for("Stop", None), Some("idle"));
    }

    #[test]
    fn permission_modes_map_to_cli_values() {
        assert_eq!(permission_mode_arg("default"), Some("manual"));
        assert_eq!(permission_mode_arg("auto"), Some("auto"));
        assert_eq!(permission_mode_arg("plan"), Some("plan"));
        assert_eq!(permission_mode_arg("bypassPermissions"), None);
        assert_eq!(permission_mode_arg("nonsense"), None);
    }
}
