#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod discord;
mod updater;

use discord::Event;
use tauri::WebviewWindowBuilder;

fn main() {
    // The desktop window loads the live Pico website. No compiler or
    // project data is bundled. Discord IPC stays entirely in native Rust.
    let tx = discord::start();
    let setup_tx = tx.clone();
    let preference = updater::ThemePreference::default();
    let mut builder = tauri::Builder::default()
        .register_uri_scheme_protocol("pico-update", |ctx, request| {
            let allowed = ctx.webview_label() == "pico-update" && request.uri().path() == "/" && request.method() == tauri::http::Method::GET;
            tauri::http::Response::builder()
                .status(if allowed { 200 } else { 404 })
                .header("Content-Type", "text/html; charset=utf-8")
                .header("Cache-Control", "no-store")
                .header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
                .body(if allowed { updater::dialog_html().into_bytes() } else { Vec::new() })
                .expect("valid local update response")
        });
    if updater::enabled() {
        builder = builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_dialog::init());
    }
    builder
        .setup(move |app| {
            let navigation_tx = setup_tx.clone();
            let load_tx = setup_tx.clone();
            let title_tx = setup_tx.clone();
            let title_preference = preference.clone();
            let mut window = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
            if cfg!(feature = "microsoft-store") {
                // Microsoft Store owns updates. Bypass the legacy website gate.
                window = window.initialization_script("Object.defineProperty(window, '__PICO_STORE_BUILD__', { value: true }); Object.defineProperty(window, '__PICO_NATIVE_UPDATER__', { value: true });");
            } else if updater::enabled() {
                window = window.visible(false).initialization_script("Object.defineProperty(window, '__PICO_NATIVE_UPDATER__', { value: true });");
            }
            window
                .on_navigation(move |url| {
                    let _ = navigation_tx.send(Event::Page(discord::activity_for_url(url)));
                    true
                })
                .on_page_load(move |window, payload| {
                    let _ = load_tx.send(Event::Page(discord::activity_for_url(payload.url())));
                    updater::request_theme(&window, payload.url(), payload.event());
                })
                .on_document_title_changed(move |window, title| {
                    // React changes the document title after History API navigation.
                    // Use only the actual URL, never the potentially private title.
                    updater::record_theme(&window, &title, &title_preference);
                    let page = window.url().ok().and_then(|url| discord::activity_for_url(&url));
                    let _ = title_tx.send(Event::Page(page));
                })
                .build()?;
            updater::start(app.handle().clone(), preference.clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to start Pico")
        .run(move |_, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                let _ = tx.send(Event::Stop);
                // Process exit also closes the local IPC pipe and removes activity.
            }
        });
}
