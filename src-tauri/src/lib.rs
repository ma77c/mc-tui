mod pty;
mod storage;

use pty::PtyManager;
use serde::Serialize;
use std::sync::Mutex;
use storage::Config;
use tauri::{AppHandle, Manager, State};

struct AppState {
    pty_manager: Mutex<PtyManager>,
}

#[derive(Serialize)]
struct SpawnedPane {
    id: String,
    cwd: String,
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
    cols: u16,
    rows: u16,
) -> Result<SpawnedPane, String> {
    if !is_uuid(&pty_id) {
        return Err("pty_id must be a UUID".into());
    }
    let dir = storage::resolve_cwd(&app, cwd.as_deref());

    let (program, args) = match kind.as_str() {
        "claude" => {
            let args = match session_id.filter(|id| is_uuid(id)) {
                Some(id) if storage::claude_session_exists(&app, &id) => vec!["--resume".into(), id],
                Some(id) => vec!["--session-id".into(), id],
                None => vec![],
            };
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
        .spawn(pty_id, &program, &args, &dir, cols, rows, app.clone())
        .map_err(|e| e.to_string())?;
    Ok(SpawnedPane {
        id,
        cwd: dir.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn write_pty(state: State<AppState>, id: String, data: String) -> Result<(), String> {
    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    manager.write(&id, data.as_bytes()).map_err(|e| e.to_string())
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
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(AppState {
            pty_manager: Mutex::new(PtyManager::new()),
        })
        .invoke_handler(tauri::generate_handler![
            spawn_pane,
            write_pty,
            resize_pty,
            close_pty,
            get_config,
            set_config,
            load_state,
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
