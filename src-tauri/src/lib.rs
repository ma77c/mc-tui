mod pty;

use pty::PtyManager;
use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

struct AppState {
    pty_manager: Mutex<PtyManager>,
}

#[derive(Serialize)]
struct PtySession {
    id: String,
}

#[tauri::command]
fn spawn_shell(state: State<AppState>, app_handle: tauri::AppHandle, cols: u16, rows: u16) -> Result<PtySession, String> {
    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    let id = manager.spawn_shell(cols, rows, app_handle).map_err(|e| e.to_string())?;
    Ok(PtySession { id })
}

#[tauri::command]
fn spawn_claude(state: State<AppState>, app_handle: tauri::AppHandle, cols: u16, rows: u16) -> Result<PtySession, String> {
    let mut manager = state.pty_manager.lock().map_err(|e| e.to_string())?;
    let id = manager.spawn_claude(cols, rows, app_handle).map_err(|e| e.to_string())?;
    Ok(PtySession { id })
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppState {
            pty_manager: Mutex::new(PtyManager::new()),
        })
        .invoke_handler(tauri::generate_handler![
            spawn_shell,
            spawn_claude,
            write_pty,
            resize_pty,
            close_pty,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
