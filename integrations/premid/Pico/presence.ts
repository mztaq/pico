// PreMiD API v1. This activity reads only Pico's public route, not its DOM,
// project contents, arbitrary page titles, cookies or account details.
const presence = new Presence({ clientId: "1580593149003436064" });
const workspaces = new Map([
  ["pseudocode", "Pseudocode Compiler"],
  ["python", "Python Compiler"],
  ["flowchart", "Flowchart Builder"],
  ["algorithm", "Algorithm Visualizer"],
  ["logic", "Logic Sim"],
  ["cpu", "CPU Studio"],
  ["binary", "Binary Lab"],
  ["sql", "SQL Playground"],
  ["traffic", "Traffic Storm"],
  ["games", "Games"],
  ["learn", "Learn and practice"],
]);
let started = Math.floor(Date.now() / 1000);
let active = false;

presence.on("UpdateData", () => {
  const url = new URL(window.location.href);
  const path = url.pathname.replace(/\/+$/, "");
  let details;
  if (url.origin === "https://picompiler.pages.dev") {
    if (path === "" || path === "/index.html") details = "Browsing Pico";
    else if (path === "/app") details = workspaces.get(url.searchParams.get("tool") || "") || "Choosing a workspace";
    else if (path === "/app/game/blackout-protocol" || path === "/app/game/blackout-protocol.html") details = "Blackout Protocol";
    else if (path === "/mcp-docs" || path === "/mcp-docs.html") details = "Reading MCP documentation";
    else if (["/app/team", "/app/privacy", "/app/cookies", "/app/terms", "/app/ai-usage", "/app/report"].includes(path)) details = "Browsing Pico";
    else if (path.startsWith("/app/")) details = workspaces.get(path.slice(5));
  }
  if (!details) {
    if (active) presence.clearActivity();
    active = false;
    return;
  }
  if (!active) started = Math.floor(Date.now() / 1000);
  active = true;
  presence.setActivity({
    details,
    state: "Using Pico in browser",
    largeImageKey: "pico",
    largeImageText: "Pico",
    startTimestamp: started,
    buttons: [{ label: "Open Pico", url: "https://picompiler.pages.dev/" }],
  });
});
