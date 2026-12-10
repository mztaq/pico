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
            "Pico {} is available. Save any open work before updating. Pico will download the update, install it and restart.",
            update.version
        );
        let accepted = app.dialog()
            .message(message)
            .title("Pico update available")
            .buttons(MessageDialogButtons::OkCancelCustom("Update and restart".into(), "Later".into()))
            .blocking_show();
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
