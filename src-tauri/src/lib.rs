use std::fs::{self, OpenOptions};
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

struct SidecarState(Mutex<Option<CommandChild>>);

fn stop_sidecar(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<SidecarState>() {
        if let Ok(mut guard) = state.0.lock() {
            if let Some(child) = guard.take() {
                let _ = child.kill();
            }
        }
    }
}

fn is_backend_port_already_open() -> bool {
    if let Ok(addr) = "127.0.0.1:4000".parse::<SocketAddr>() {
        TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok()
    } else {
        false
    }
}

fn prisma_engine_filename() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "query_engine-windows.dll.node"
    }
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        "libquery_engine-darwin-arm64.dylib.node"
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        "libquery_engine-darwin.dylib.node"
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        "libquery_engine-debian-openssl-3.0.x.so.node"
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let resource_dir = app.path().resource_dir()?;
            let logs_dir = app_data_dir.join("logs");
            fs::create_dir_all(&logs_dir)?;

            let log_file_path = logs_dir.join("backend.log");

            // Avoid double-spawning if a local dev backend is already bound on 127.0.0.1:4000
            if is_backend_port_already_open() {
                if let Ok(mut file) = OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&log_file_path)
                {
                    let _ = file.write_all(
                        b"[tauri] Port 127.0.0.1:4000 already open; reusing existing backend process.\n",
                    );
                }
                app.manage(SidecarState(Mutex::new(None)));
                return Ok(());
            }

            let engine_path = resource_dir.join("prisma").join(prisma_engine_filename());

            let mut sidecar_cmd = app
                .shell()
                .sidecar("backend")
                .map_err(|e| format!("Failed to configure backend sidecar: {e}"))?
                .env("NODE_ENV", "production")
                .env("HOST", "127.0.0.1")
                .env("PORT", "4000")
                .env(
                    "MEDICAL_RMS_DATA_DIR",
                    app_data_dir.to_string_lossy().to_string(),
                )
                .env(
                    "MEDICAL_RMS_RESOURCE_DIR",
                    resource_dir.to_string_lossy().to_string(),
                );

            if engine_path.exists() {
                sidecar_cmd = sidecar_cmd.env(
                    "PRISMA_QUERY_ENGINE_LIBRARY",
                    engine_path.to_string_lossy().to_string(),
                );
            }

            let (mut rx, child) = sidecar_cmd
                .spawn()
                .map_err(|e| format!("Failed to spawn backend sidecar: {e}"))?;

            app.manage(SidecarState(Mutex::new(Some(child))));

            tauri::async_runtime::spawn(async move {
                while let Some(event) = rx.recv().await {
                    let line = match event {
                        CommandEvent::Stdout(bytes) => {
                            format!("[stdout] {}\n", String::from_utf8_lossy(&bytes).trim_end())
                        }
                        CommandEvent::Stderr(bytes) => {
                            format!("[stderr] {}\n", String::from_utf8_lossy(&bytes).trim_end())
                        }
                        CommandEvent::Error(err) => format!("[error] {err}\n"),
                        CommandEvent::Terminated(payload) => format!(
                            "[terminated] code={:?} signal={:?}\n",
                            payload.code, payload.signal
                        ),
                        _ => continue,
                    };

                    if let Ok(mut file) = OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(&log_file_path)
                    {
                        let _ = file.write_all(line.as_bytes());
                    }
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Error while building Medical Store RMS Tauri application");

    app.run(|app_handle, event| match event {
        RunEvent::Exit | RunEvent::ExitRequested { .. } => {
            stop_sidecar(app_handle);
        }
        RunEvent::WindowEvent {
            label,
            event: WindowEvent::Destroyed,
            ..
        } if label == "main" => {
            stop_sidecar(app_handle);
        }
        _ => {}
    });
}
