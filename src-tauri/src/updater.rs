//! Native-only startup update checks. No updater IPC permissions are
//! exposed to Pico's remote webview.
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

pub fn enabled() -> bool {
    option_env!("PICO_UPDATER_PUBLIC_KEY").is_some_and(|key| !key.trim().is_empty())
}

fn show_workspace(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn start(app: AppHandle) {
    if !enabled() { return; }
    tauri::async_runtime::spawn(async move {
        // The signed native build keeps its workspace hidden until this
        // bounded startup check finishes, so restarting cannot interrupt work.
        // An offline or unavailable update server never locks out users.
        let Ok(updater) = app.updater() else {
            show_workspace(&app);
            return;
        };
        let Ok(Ok(Some(update))) = tokio::time::timeout(Duration::from_secs(8), updater.check()).await else {
            show_workspace(&app);
            return;
        };
        let accepted = app.dialog()
            .message(format!("Pico {} is required. Restart to download and install the latest desktop version.", update.version))
            .title("Pico critical update")
            .buttons(MessageDialogButtons::OkCustom("Restart".into()))
            .blocking_show();
        if !accepted {
            // Closing the prompt closes Pico before the workspace opens.
            // Never install without the user's Restart action.
            app.exit(0);
            return;
        }
        // Tauri verifies the embedded public key before installation. On
        // Windows the installer itself handles exiting and relaunching.
        match update.download_and_install(|_, _| {}, || {}).await {
            Ok(()) => app.restart(),
            Err(_) => {
                app.dialog()
                    .message("The update could not be installed. Your current version is still available. Try again the next time you open Pico.")
                    .title("Pico update")
                    .blocking_show();
                show_workspace(&app);
            }
        }
    });
}
