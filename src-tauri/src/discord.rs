use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use std::{
    sync::mpsc::{self, Receiver, Sender, TryRecvError},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::Url;

const APP_ID: &str = "1580593149003436064";
const ASSET: &str = "pico";
const WEBSITE: &str = "https://picompiler.pages.dev/";
const POLL: Duration = Duration::from_secs(5);
const REFRESH: Duration = Duration::from_secs(30);

pub enum Event {
    Page(Option<&'static str>),
    Stop,
}

fn workspace_name(workspace: &str) -> Option<&'static str> {
    match workspace {
        "pseudocode" => Some("Pseudocode Compiler"),
        "python" => Some("Python Compiler"),
        "flowchart" => Some("Flowchart Builder"),
        "algorithm" => Some("Algorithm Visualizer"),
        "logic" => Some("Logic Sim"),
        "cpu" => Some("CPU Studio"),
        "binary" => Some("Binary Lab"),
        "sql" => Some("SQL Playground"),
        "traffic" => Some("Traffic Storm"),
        "games" => Some("Games"),
        "learn" => Some("Learn and practice"),
        _ => None,
    }
}

/// Only send fixed public workspace labels, never arbitrary titles, URLs,
/// file names, code, console input, or other user content.
pub fn activity_for_url(url: &Url) -> Option<&'static str> {
    if url.scheme() != "https" || url.host_str() != Some("picompiler.pages.dev")
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty() || url.password().is_some()
    {
        return None;
    }
    let path = url.path().trim_end_matches('/');
    match path {
        "" | "/index.html" => Some("Browsing Pico"),
        "/app" => Some(url.query_pairs()
            .find(|(key, _)| key == "tool")
            .and_then(|(_, value)| workspace_name(&value))
            .unwrap_or("Choosing a workspace")),
        "/app/game/blackout-protocol" | "/app/game/blackout-protocol.html" => Some("Blackout Protocol"),
        "/mcp-docs" | "/mcp-docs.html" => Some("Reading MCP documentation"),
        "/app/team" | "/app/privacy" | "/app/cookies" | "/app/terms" | "/app/ai-usage" | "/app/report" => Some("Browsing Pico"),
        _ => path.strip_prefix("/app/").and_then(workspace_name),
    }
}

fn unix_seconds() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs() as i64
}

fn platform() -> &'static str {
    if cfg!(target_os = "windows") { "Using Pico on Windows" }
    else if cfg!(target_os = "macos") { "Using Pico on macOS" }
    else if cfg!(target_os = "linux") { "Using Pico on Linux" }
    else { "Using Pico Desktop" }
}

fn clear(client: &mut Option<DiscordIpcClient>) {
    if let Some(mut connected) = client.take() {
        let _ = connected.clear_activity();
        let _ = connected.close();
    }
}

fn worker(rx: Receiver<Event>) {
    let mut client: Option<DiscordIpcClient> = None;
    let mut wanted = None;
    let mut sent = None;
    let mut started = unix_seconds();
    let mut refreshed = Instant::now();
    loop {
        // Coalesce navigation events and limit activity updates to one per
        // five seconds. Never connect to Discord on the GUI thread.
        loop {
            match rx.try_recv() {
                Ok(Event::Page(page)) => {
                    if wanted.is_none() && page.is_some() { started = unix_seconds(); }
                    wanted = page;
                }
                Ok(Event::Stop) | Err(TryRecvError::Disconnected) => {
                    clear(&mut client);
                    return;
                }
                Err(TryRecvError::Empty) => break,
            }
        }
        if let Some(label) = wanted {
            if client.is_none() {
                let mut candidate = DiscordIpcClient::new(APP_ID);
                if candidate.connect().is_ok() {
                    client = Some(candidate);
                    sent = None;
                }
            }
            if let Some(connected) = client.as_mut() {
                if sent != Some(label) || refreshed.elapsed() >= REFRESH {
                    let presence = activity::Activity::new()
                        .details(label)
                        .state(platform())
                        .timestamps(activity::Timestamps::new().start(started))
                        .assets(activity::Assets::new().large_image(ASSET).large_text("Pico"))
                        .buttons(vec![activity::Button::new("Open Pico", WEBSITE)]);
                    if connected.set_activity(presence).is_ok() {
                        sent = Some(label);
                        refreshed = Instant::now();
                    } else {
                        let _ = connected.close();
                        client = None;
                        sent = None;
                    }
                }
            }
        } else if client.is_some() {
            clear(&mut client);
            sent = None;
        }
        thread::sleep(POLL);
    }
}

pub fn start() -> Sender<Event> {
    let (tx, rx) = mpsc::channel();
    // Discord is optional. A failed thread launch must not prevent Pico opening.
    let _ = thread::Builder::new().name("pico-discord".into()).spawn(move || worker(rx));
    tx
}

#[cfg(test)]
mod tests {
    use super::*;
    fn label(url: &str) -> Option<&'static str> {
        activity_for_url(&Url::parse(url).unwrap())
    }
    #[test]
    fn maps_all_public_workspaces() {
        assert_eq!(label("https://picompiler.pages.dev/app/pseudocode"), Some("Pseudocode Compiler"));
        assert_eq!(label("https://picompiler.pages.dev/app/python"), Some("Python Compiler"));
        assert_eq!(label("https://picompiler.pages.dev/app/flowchart"), Some("Flowchart Builder"));
        assert_eq!(label("https://picompiler.pages.dev/app/algorithm"), Some("Algorithm Visualizer"));
        assert_eq!(label("https://picompiler.pages.dev/app/logic"), Some("Logic Sim"));
        assert_eq!(label("https://picompiler.pages.dev/app/cpu"), Some("CPU Studio"));
        assert_eq!(label("https://picompiler.pages.dev/app/binary"), Some("Binary Lab"));
        assert_eq!(label("https://picompiler.pages.dev/app/sql"), Some("SQL Playground"));
        assert_eq!(label("https://picompiler.pages.dev/app/traffic"), Some("Traffic Storm"));
        assert_eq!(label("https://picompiler.pages.dev/app/games"), Some("Games"));
        assert_eq!(label("https://picompiler.pages.dev/app/learn"), Some("Learn and practice"));
        assert_eq!(label("https://picompiler.pages.dev/app/?tool=python"), Some("Python Compiler"));
        assert_eq!(label("https://picompiler.pages.dev/app/game/blackout-protocol"), Some("Blackout Protocol"));
        assert_eq!(label("https://picompiler.pages.dev/app"), Some("Choosing a workspace"));
        assert_eq!(label("https://picompiler.pages.dev/"), Some("Browsing Pico"));
        assert_eq!(label("https://picompiler.pages.dev/app/python?project=private"), Some("Python Compiler"));
    }
    #[test]
    fn rejects_untrusted_origins_and_unknown_paths() {
        for url in ["http://picompiler.pages.dev/app/python", "https://picompiler.pages.dev.evil.example/app/python",
            "https://picompiler.pages.dev:8443/app/python", "https://evil.example/app/python",
            "https://picompiler.pages.dev/app/private-project", "https://picompiler.pages.dev/api/usage"] {
            assert_eq!(label(url), None);
        }
    }
}
