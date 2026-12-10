#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod discord;

use discord::Event;
use tauri::WebviewWindowBuilder;

fn main() {
    // The desktop window loads the live Pico website. No compiler or
    // project data is bundled. Discord IPC stays entirely in native Rust.
    let tx = discord::start();
    let setup_tx = tx.clone();
    tauri::Builder::default()
        .setup(move |app| {
            let navigation_tx = setup_tx.clone();
            let load_tx = setup_tx.clone();
            let title_tx = setup_tx.clone();
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(move |url| {
                    let _ = navigation_tx.send(Event::Page(discord::activity_for_url(url)));
                    true
                })
                .on_page_load(move |_, payload| {
                    let _ = load_tx.send(Event::Page(discord::activity_for_url(payload.url())));
                })
                .on_document_title_changed(move |window, _title| {
                    // React changes the document title after History API navigation.
                    // Use only the actual URL, never the potentially private title.
                    let page = window.url().ok().and_then(|url| discord::activity_for_url(&url));
                    let _ = title_tx.send(Event::Page(page));
                })
                .build()?;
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
