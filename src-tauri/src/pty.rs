use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::collections::HashMap;
use std::io::Write;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::Emitter;

/// Shared between the session (which kills it on close) and the reader thread
/// (which collects the exit code when it ends on its own).
type SharedChild = Arc<Mutex<Box<dyn Child + Send + Sync>>>;

/// Payload of `pty-exit-<id>`. `code` is None when it couldn't be read.
#[derive(Clone, serde::Serialize)]
struct ExitInfo {
    code: Option<u32>,
}

pub struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: SharedChild,
}

impl Drop for PtySession {
    // kill() sends SIGHUP, then SIGKILL if the process survives a short grace period;
    // wait() reaps it so no zombie is left behind.
    fn drop(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

/// The exit code of a process whose PTY just closed. It usually has exited
/// already; poll briefly without holding the lock, so a close can still kill it.
fn exit_code(child: &SharedChild) -> Option<u32> {
    for _ in 0..40 {
        if let Ok(mut child) = child.lock() {
            match child.try_wait() {
                Ok(Some(status)) => return Some(status.exit_code()),
                Ok(None) => {}
                Err(_) => return None,
            }
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    None
}

pub struct PtyManager {
    sessions: HashMap<String, PtySession>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
        }
    }

    pub fn spawn(
        &mut self,
        id: String,
        program: &str,
        args: &[String],
        env: &[(String, String)],
        cwd: &Path,
        cols: u16,
        rows: u16,
        app_handle: tauri::AppHandle,
    ) -> Result<String, Box<dyn std::error::Error>> {
        if self.sessions.contains_key(&id) {
            return Err(format!("PTY id already in use: {id}").into());
        }

        let pty_system = native_pty_system();
        let pair = pty_system.openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })?;

        let mut cmd = CommandBuilder::new(program);
        cmd.args(args);
        cmd.cwd(cwd);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        for (key, value) in env {
            cmd.env(key, value);
        }

        let child: SharedChild = Arc::new(Mutex::new(pair.slave.spawn_command(cmd)?));
        let child_for_reader = Arc::clone(&child);

        let writer = pair.master.take_writer()?;
        let mut reader = pair.master.try_clone_reader()?;

        let id_clone = id.clone();

        // Ends once the process exits and the PTY reports EOF/EIO, then tells the
        // frontend, which closes the pane.
        std::thread::spawn(move || {
            let mut buf = vec![0u8; 8192];
            loop {
                match std::io::Read::read(&mut reader, &mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let data: Vec<u8> = buf[..n].to_vec();
                        let _ = app_handle.emit(
                            &format!("pty-output-{}", id_clone),
                            data,
                        );
                    }
                    Err(_) => break,
                }
            }
            let code = exit_code(&child_for_reader);
            let _ = app_handle.emit(&format!("pty-exit-{}", id_clone), ExitInfo { code });
        });

        self.sessions.insert(
            id.clone(),
            PtySession {
                master: pair.master,
                writer,
                child,
            },
        );

        Ok(id)
    }

    pub fn contains(&self, id: &str) -> bool {
        self.sessions.contains_key(id)
    }

    pub fn write(&mut self, id: &str, data: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
        let session = self.sessions.get_mut(id).ok_or("PTY session not found")?;
        session.writer.write_all(data)?;
        session.writer.flush()?;
        Ok(())
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), Box<dyn std::error::Error>> {
        let session = self.sessions.get(id).ok_or("PTY session not found")?;
        session.master.resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })?;
        Ok(())
    }

    pub fn close(&mut self, id: &str) -> Result<(), Box<dyn std::error::Error>> {
        if let Some(session) = self.sessions.remove(id) {
            // Killing can take a few hundred ms; don't hold the manager lock for it.
            std::thread::spawn(move || drop(session));
        }
        Ok(())
    }

    pub fn close_all(&mut self) {
        self.sessions.clear();
    }
}
