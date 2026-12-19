// Shotkit Companion: the visual half of the Shotkit Raycast extension.
//
//   shotkit-companion annotate <image>   annotation editor
//   shotkit-companion preview  <image>   floating "quick access" preview (bottom-left)
//   shotkit-companion pin      <image>   always-on-top pinned screenshot
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine};
use std::borrow::Cow;
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Monitor, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

/// Which file each window shows (window label -> path).
#[derive(Default)]
struct Files(Mutex<HashMap<String, String>>);

static WINDOW_COUNTER: AtomicUsize = AtomicUsize::new(0);

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

#[tauri::command]
fn window_file(window: WebviewWindow, files: State<Files>) -> Result<String, String> {
    files
        .0
        .lock()
        .unwrap()
        .get(window.label())
        .cloned()
        .ok_or_else(|| "No file for this window".into())
}

#[tauri::command]
fn read_file(path: String) -> Result<tauri::ipc::Response, String> {
    std::fs::read(&path).map(tauri::ipc::Response::new).map_err(err)
}

#[tauri::command]
fn write_png(path: String, data: String) -> Result<(), String> {
    let bytes = STANDARD.decode(data).map_err(err)?;
    std::fs::write(path, bytes).map_err(err)
}

fn copy_rgba(img: image::DynamicImage) -> Result<(), String> {
    let rgba = img.to_rgba8();
    let (width, height) = rgba.dimensions();
    let mut clipboard = arboard::Clipboard::new().map_err(err)?;
    clipboard
        .set_image(arboard::ImageData {
            width: width as usize,
            height: height as usize,
            bytes: Cow::Owned(rgba.into_raw()),
        })
        .map_err(err)
}

#[tauri::command]
fn copy_png(data: String) -> Result<(), String> {
    let bytes = STANDARD.decode(data).map_err(err)?;
    copy_rgba(image::load_from_memory(&bytes).map_err(err)?)
}

#[tauri::command]
fn copy_image_file(path: String) -> Result<(), String> {
    copy_rgba(image::open(&path).map_err(err)?)
}

#[tauri::command]
fn reveal(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("explorer")
        .arg(format!("/select,{}", path))
        .spawn();
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").args(["-R", &path]).spawn();
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let result = std::process::Command::new("xdg-open")
        .arg(Path::new(&path).parent().unwrap_or(Path::new("/")))
        .spawn();
    result.map(|_| ()).map_err(err)
}

#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    std::fs::remove_file(path).map_err(err)
}

// Must be async: creating a window from a synchronous command deadlocks on Windows
// (the new webview waits for the event loop that the sync command is blocking).
#[tauri::command]
async fn open_mode(app: AppHandle, mode: String, path: String) -> Result<(), String> {
    let files = app.state::<Files>();
    open_window(&app, &files, &mode, &path).map_err(err)
}

/// The monitor under the mouse cursor, falling back to the primary monitor.
fn active_monitor(app: &AppHandle) -> Option<Monitor> {
    if let Ok(cursor) = app.cursor_position() {
        if let Ok(Some(m)) = app.monitor_from_point(cursor.x, cursor.y) {
            return Some(m);
        }
    }
    app.primary_monitor().ok().flatten()
}

/// Work area of a monitor in logical pixels: (x, y, width, height).
fn work_area(m: &Monitor) -> (f64, f64, f64, f64) {
    let scale = m.scale_factor();
    let area = m.work_area();
    (
        area.position.x as f64 / scale,
        area.position.y as f64 / scale,
        area.size.width as f64 / scale,
        area.size.height as f64 / scale,
    )
}

fn open_window(app: &AppHandle, files: &Files, mode: &str, path: &str) -> Result<(), Box<dyn std::error::Error>> {
    if !Path::new(path).is_file() {
        return Err(format!("File not found: {path}").into());
    }
    let label = format!("{mode}-{}", WINDOW_COUNTER.fetch_add(1, Ordering::SeqCst));
    files.0.lock().unwrap().insert(label.clone(), path.to_string());

    let monitor = active_monitor(app);
    let (mx, my, mw, mh) = monitor.as_ref().map(work_area).unwrap_or((0.0, 0.0, 1440.0, 900.0));
    let scale = monitor.as_ref().map(|m| m.scale_factor()).unwrap_or(1.0);
    let (iw, ih) = image::image_dimensions(path).unwrap_or((1600, 1000));
    // Screenshots are in physical pixels; show them at their logical size.
    let (iw, ih) = (iw as f64 / scale, ih as f64 / scale);
    let name = Path::new(path).file_name().and_then(|n| n.to_str()).unwrap_or("Image");

    match mode {
        "annotate" => {
            let w = (iw + 80.0).clamp(760.0, mw * 0.92);
            let h = (ih + 150.0).clamp(520.0, mh * 0.92);
            WebviewWindowBuilder::new(app, &label, WebviewUrl::App("annotate.html".into()))
                .title(format!("Annotate — {name}"))
                .inner_size(w, h)
                .min_inner_size(720.0, 480.0)
                .position(mx + (mw - w) / 2.0, my + (mh - h) / 2.0)
                .focused(true)
                .build()?;
        }
        "preview" => {
            // Card of max 300×220 plus a margin for the CSS shadow.
            let margin = 18.0;
            let ratio = (300.0 / iw).min(220.0 / ih);
            let cw = (iw * ratio).clamp(160.0, 300.0);
            let ch = (ih * ratio).clamp(90.0, 220.0);
            let (w, h) = (cw + margin * 2.0, ch + margin * 2.0);
            WebviewWindowBuilder::new(app, &label, WebviewUrl::App("preview.html".into()))
                .title("Shotkit Preview")
                .inner_size(w, h)
                .position(mx + 8.0, my + mh - h - 8.0)
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .focused(false)
                .build()?;
        }
        "pin" => {
            let ratio = (mw * 0.6 / iw).min(mh * 0.6 / ih).min(1.0);
            let (w, h) = ((iw * ratio).max(80.0), (ih * ratio).max(60.0));
            let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("pin.html".into()))
                .title(format!("Pinned — {name}"))
                .inner_size(w, h)
                .position(mx + (mw - w) / 2.0, my + (mh - h) / 2.0)
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .always_on_top(true)
                .resizable(true)
                .focused(true)
                .build()?;
            window.set_size(LogicalSize::new(w, h))?;
            window.set_position(LogicalPosition::new(mx + (mw - w) / 2.0, my + (mh - h) / 2.0))?;
        }
        other => return Err(format!("Unknown mode '{other}'. Use annotate, preview or pin.").into()),
    }
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let launch = match (args.get(1), args.get(2)) {
        (Some(mode), Some(path)) => Some((mode.clone(), path.clone())),
        _ => None,
    };
    eprintln!("shotkit-companion: start pid={} args={:?}", std::process::id(), &args[1..]);

    tauri::Builder::default()
        .manage(Files::default())
        .invoke_handler(tauri::generate_handler![
            window_file,
            read_file,
            write_png,
            copy_png,
            copy_image_file,
            reveal,
            delete_file,
            open_mode
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            match &launch {
                Some((mode, path)) => {
                    let files = app.state::<Files>();
                    match open_window(&handle, &files, mode, path) {
                        Ok(()) => eprintln!("shotkit-companion: opened {mode} window"),
                        Err(e) => {
                            eprintln!("shotkit-companion: failed to open {mode} window: {e}");
                            std::process::exit(1);
                        }
                    }
                }
                None => {
                    WebviewWindowBuilder::new(app, "about", WebviewUrl::App("about.html".into()))
                        .title("Shotkit Companion")
                        .inner_size(460.0, 300.0)
                        .resizable(false)
                        .center()
                        .build()?;
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                eprintln!("shotkit-companion: window {} closed", window.label());
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Shotkit Companion");
}
