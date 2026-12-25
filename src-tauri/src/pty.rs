use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use std::collections::HashMap;
use std::io::Write;
use std::sync::Arc;
use tauri::Emitter;

pub struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    alive: Arc<std::sync::atomic::AtomicBool>,
}

pub struct PtyManager {
    sessions: HashMap<String, PtySession>,
    counter: u64,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
            counter: 0,
        }
    }

    pub fn spawn_shell(
        &mut self,
        cols: u16,
        rows: u16,
        app_handle: tauri::AppHandle,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string());
        self.spawn_command(&shell, &[], cols, rows, app_handle)
    }

    pub fn spawn_claude(
        &mut self,
        cols: u16,
        rows: u16,
        app_handle: tauri::AppHandle,
    ) -> Result<String, Box<dyn std::error::Error>> {
        self.spawn_command("claude", &[], cols, rows, app_handle)
    }

    fn spawn_command(
        &mut self,
        program: &str,
        args: &[&str],
        cols: u16,
        rows: u16,
        app_handle: tauri::AppHandle,
    ) -> Result<String, Box<dyn std::error::Error>> {
        self.counter += 1;
        let id = format!("pty-{}", self.counter);

        let pty_system = native_pty_system();
        let pair = pty_system.openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })?;

        let mut cmd = CommandBuilder::new(program);
        for arg in args {
            cmd.arg(arg);
        }
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");

        let child = pair.slave.spawn_command(cmd)?;
        drop(child);

        let writer = pair.master.take_writer()?;
        let mut reader = pair.master.try_clone_reader()?;

        let alive = Arc::new(std::sync::atomic::AtomicBool::new(true));
        let alive_clone = alive.clone();
        let id_clone = id.clone();

        std::thread::spawn(move || {
            let mut buf = vec![0u8; 8192];
            while alive_clone.load(std::sync::atomic::Ordering::Relaxed) {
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
        });

        self.sessions.insert(
            id.clone(),
            PtySession {
                master: pair.master,
                writer,
                alive,
            },
        );

        Ok(id)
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
            session.alive.store(false, std::sync::atomic::Ordering::Relaxed);
        }
        Ok(())
    }
}
