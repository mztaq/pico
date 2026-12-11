//! Startup-only native updater. The update UI is bundled locally and has
//! no remote IPC permissions. Only its own trusted click accepts an update.
use std::{sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}}, time::{Duration, Instant}};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri::webview::PageLoadEvent;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;
use tokio::sync::mpsc;

const LABEL: &str = "pico-update";
const THEME_PREFIX: &str = "pico-native-theme:";
pub type ThemePreference = Arc<Mutex<Option<String>>>;

pub fn enabled() -> bool {
    !cfg!(feature = "microsoft-store") && option_env!("PICO_UPDATER_PUBLIC_KEY").is_some_and(|key| !key.trim().is_empty())
}

pub fn dialog_html() -> String {
    include_str!("update-dialog.html").replace("<!--PICO_LOGO-->", include_str!("../../public/pico-logo.svg"))
}

fn trusted_site(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some("picompiler.pages.dev")
        && url.port_or_known_default() == Some(443)
        && url.username().is_empty() && url.password().is_none()
}

fn local_dialog_url(url: &Url) -> bool {
    (url.scheme() == "pico-update" && url.host_str() == Some("localhost")
        || url.scheme() == "http" && url.host_str() == Some("pico-update.localhost"))
        && url.path() == "/" && url.query().is_none() && url.fragment().is_none()
}

fn safe_theme(title: &str) -> Option<&str> {
    let id = title.strip_prefix(THEME_PREFIX)?;
    (!id.is_empty() && id.len() <= 64 && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')).then_some(id)
}

fn apply_theme(window: &WebviewWindow, preference: &ThemePreference) {
    if let Ok(saved) = preference.lock() {
        if let Some(id) = saved.as_ref() {
            if let Ok(json) = serde_json::to_string(id) {
                let _ = window.eval(format!("window.picoTheme?.({json})"));
            }
        }
    }
}

// Read only the saved theme identifier from the existing website origin.
// A remote page can influence cosmetic colors, but never accept an update.
pub fn request_theme(window: &WebviewWindow, url: &Url, event: PageLoadEvent) {
    if !enabled() || !trusted_site(url) || !matches!(event, PageLoadEvent::Finished)
        || window.is_visible().unwrap_or(true) { return; }
    let _ = window.eval(r#"(() => {
      let theme = 'catppuccin-mocha';
      for (const version of [6, 5, 4, 3]) {
        try {
          const saved = JSON.parse(localStorage.getItem('pico.settings.v' + version) || 'null');
          if (saved && typeof saved.theme === 'string') { theme = saved.theme; break; }
        } catch {}
      }
      const old = document.title;
      const report = 'pico-native-theme:' + theme;
      document.title = report;
      setTimeout(() => { if (document.title === report) document.title = old; }, 150);
    })()"#);
}

pub fn record_theme(window: &WebviewWindow, title: &str, preference: &ThemePreference) {
    if !window.url().is_ok_and(|url| trusted_site(&url)) { return; }
    if let Some(id) = safe_theme(title) {
        if let Ok(mut saved) = preference.lock() { *saved = Some(id.to_owned()); }
        if let Some(dialog) = window.app_handle().get_webview_window(LABEL) {
            apply_theme(&dialog, preference);
        }
    }
}

fn show_workspace(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

enum Action { Ready, Restart, Close }

async fn prompt(app: &AppHandle, preference: ThemePreference) -> Option<(WebviewWindow, mpsc::UnboundedReceiver<Action>)> {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let title_tx = tx.clone();
    let installing = Arc::new(AtomicBool::new(false));
    let title_installing = installing.clone();
    let url = Url::parse("pico-update://localhost/").ok()?;
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::CustomProtocol(url))
        .title("Update Pico")
        .inner_size(570., 340.)
        .center()
        .resizable(false)
        .maximizable(false)
        .visible(false)
        .on_navigation(local_dialog_url)
        .on_document_title_changed(move |_, title| {
            if title == "pico-update:ready" {
                let _ = title_tx.send(Action::Ready);
            } else if title == "pico-update:restart" && !title_installing.swap(true, Ordering::AcqRel) {
                let _ = title_tx.send(Action::Restart);
            }
        })
        .build().ok()?;
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            if !installing.load(Ordering::Acquire) { let _ = tx.send(Action::Close); }
        }
    });
    if !matches!(tokio::time::timeout(Duration::from_secs(8), rx.recv()).await, Ok(Some(Action::Ready))) {
        let _ = window.destroy();
        return None;
    }
    apply_theme(&window, &preference);
    if window.show().is_err() {
        let _ = window.destroy();
        return None;
    }
    let _ = window.set_focus();
    Some((window, rx))
}

pub fn start(app: AppHandle, preference: ThemePreference) {
    if !enabled() { return; }
    tauri::async_runtime::spawn(async move {
        let Ok(updater) = app.updater() else { show_workspace(&app); return; };
        let Ok(Ok(Some(update))) = tokio::time::timeout(Duration::from_secs(8), updater.check()).await else {
            show_workspace(&app);
            return;
        };
        let dialog = if let Some((window, mut actions)) = prompt(&app, preference).await {
            loop {
                match actions.recv().await {
                    Some(Action::Restart) => break Some(window),
                    Some(Action::Ready) => continue,
                    Some(Action::Close) | None => { app.exit(0); return; }
                }
            }
        } else {
            // Last-resort fallback if the local webview cannot load.
            if !app.dialog().message("Restart Pico to download and install the latest version.")
                .title("Update Pico")
                .buttons(MessageDialogButtons::OkCustom("Restart".into())).blocking_show() {
                app.exit(0); return;
            }
            None
        };
        let progress_window = dialog.clone();
        let install_window = dialog.clone();
        let mut downloaded = 0u64;
        let mut last_percent = None;
        let mut last_report = Instant::now() - Duration::from_secs(1);
        // Tauri verifies the signed payload before installation. Windows
        // exits into its installer, while macOS/Linux restart after install.
        let result = update.download_and_install(move |chunk, total| {
            downloaded = downloaded.saturating_add(chunk as u64);
            let percent = total.filter(|n| *n > 0).map(|n| ((downloaded as u128 * 100 / n as u128).min(100)) as u64);
            if last_report.elapsed() >= Duration::from_millis(150) || (percent == Some(100) && last_percent != percent) {
                if let Some(window) = &progress_window {
                    let value = percent.map(|p| p.to_string()).unwrap_or_else(|| "null".into());
                    let _ = window.eval(format!("window.picoProgress?.({value}, false)"));
                }
                last_report = Instant::now();
                last_percent = percent;
            }
        }, move || {
            if let Some(window) = &install_window { let _ = window.eval("window.picoProgress?.(100, true)"); }
        }).await;
        match result {
            Ok(()) => app.restart(),
            Err(_) => {
                if let Some(window) = dialog { let _ = window.destroy(); }
                app.dialog().message("The update could not be installed. Your current version is still available. Try again the next time you open Pico.")
                    .title("Update Pico").blocking_show();
                show_workspace(&app);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_local_dialog_origins_are_allowed() {
        for url in ["pico-update://localhost/", "http://pico-update.localhost/"] {
            assert!(local_dialog_url(&Url::parse(url).unwrap()));
        }
        for url in ["https://picompiler.pages.dev/", "http://evil.example/", "pico-update://localhost/restart", "http://pico-update.localhost/?x=1"] {
            assert!(!local_dialog_url(&Url::parse(url).unwrap()));
        }
    }
    #[test]
    fn theme_report_is_cosmetic_and_bounded() {
        assert_eq!(safe_theme("pico-native-theme:catppuccin-mocha"), Some("catppuccin-mocha"));
        assert_eq!(safe_theme("pico-update:restart"), None);
        assert_eq!(safe_theme("pico-native-theme:<script>"), None);
        assert_eq!(safe_theme("pico-native-theme:"), None);
    }
    #[test]
    fn dialog_is_local_and_contains_restart_and_progress() {
        let html = dialog_html();
        assert!(html.contains("Update Pico"));
        assert!(html.contains("pico-update:restart"));
        assert!(html.contains("event.isTrusted"));
        assert!(html.contains("<progress"));
        assert!(html.contains("<svg"));
        assert!(!html.contains("<!--PICO_LOGO-->"));
    }
}
