//! Native-only update checks. No IPC commands or updater permissions are
//! exposed to Pico's remote webview.
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

pub fn enabled() -> bool {
    option_env!("PICO_UPDATER_PUBLIC_KEY").is_some_and(|key| !key.trim().is_empty())
}

pub fn start(app: AppHandle) {
    if !enabled() { return; }
    tauri::async_runtime::spawn(async move {
        // Check at launch. Offline or unpublished updates never block startup.
        let Ok(updater) = app.updater() else { return; };
        let Ok(Some(update)) = updater.check().await else { return; };
        let message = format!(
            "Pico {} is required. Restart to download and install the latest desktop version.",
            update.version
        );
        let accepted = app.dialog()
            .message(message)
            .title("Pico critical update")
            .buttons(MessageDialogButtons::OkCustom("Restart".into()))
            .blocking_show();
        // Closing the required prompt does not silently install an update.
        // It will be offered again on the next launch.
        if !accepted { return; }
        // Tauri verifies the signed payload with the embedded public key
        // before installation. On Windows the installer handles the exit.
        match update.download_and_install(|_, _| {}, || {}).await {
            Ok(()) => app.restart(),
            Err(_) => {
                app.dialog()
                    .message("The update could not be installed. Your current version is still available. Try again the next time you open Pico.")
                    .title("Pico update")
                    .show(|_| {});
            }
        }
    });
}
