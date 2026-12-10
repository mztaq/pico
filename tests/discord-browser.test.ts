import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../integrations/premid/Pico/presence.ts", import.meta.url), "utf8");
const routes = {
  "pseudocode": "Pseudocode Compiler",
  "python": "Python Compiler",
  "flowchart": "Flowchart Builder",
  "algorithm": "Algorithm Visualizer",
  "logic": "Logic Sim",
  "cpu": "CPU Studio",
  "binary": "Binary Lab",
  "sql": "SQL Playground",
  "traffic": "Traffic Storm",
  "games": "Games",
  "learn": "Learn and practice"
};
function activity() {
  let callback: () => void = () => {};
  let value: Record<string, unknown> | null = null;
  let clientId = "";
  let time = 1700000000000;
  const window = { location: { href: "https://picompiler.pages.dev/" } };
  class Presence {
    constructor(config: { clientId: string }) { clientId = config.clientId; }
    on(_event: string, handler: () => void) { callback = handler; }
    setActivity(data: Record<string, unknown>) { value = data; }
    clearActivity() { value = null; }
  }
  runInNewContext(source, { Presence, window, URL, Map, Date: { now: () => time } });
  return {
    visit(href: string) { window.location.href = href; callback(); return value; },
    advance() { time += 60000; },
    clientId: () => clientId,
  };
}
describe("Pico browser Discord activity", () => {
  it("uses the provided application and asset and maps every workspace", () => {
    const p = activity();
    expect(p.clientId()).toBe("1580593149003436064");
    for (const [route, label] of Object.entries(routes)) {
      expect(p.visit("https://picompiler.pages.dev/app/" + route)).toMatchObject({
        details: label, state: "Using Pico in browser", largeImageKey: "pico",
        startTimestamp: 1700000000,
      });
    }
    expect(p.visit("https://picompiler.pages.dev/app?tool=python&project=private")).toMatchObject({ details: "Python Compiler" });
    expect(p.visit("https://picompiler.pages.dev/app/game/blackout-protocol")).toMatchObject({ details: "Blackout Protocol" });
  });
  it("preserves session time on workspace switches and clears unrelated pages", () => {
    const p = activity();
    p.visit("https://picompiler.pages.dev/");
    p.advance();
    expect(p.visit("https://picompiler.pages.dev/app/sql")).toMatchObject({ startTimestamp: 1700000000 });
    for (const url of ["https://picompiler.pages.dev.evil.example/app/sql", "http://picompiler.pages.dev/app/sql", "https://picompiler.pages.dev:8443/app/sql", "https://picompiler.pages.dev/api/usage", "https://picompiler.pages.dev/app/private-project"]) {
      expect(p.visit(url)).toBeNull();
    }
    expect(p.visit("https://picompiler.pages.dev/app")).toMatchObject({ startTimestamp: 1700000060, details: "Choosing a workspace" });
  });
  it("does not expose query strings or arbitrary content", () => {
    const p = activity();
    expect(JSON.stringify(p.visit("https://picompiler.pages.dev/app/python?project=secret#private"))).not.toMatch(/secret|private/);
  });
});
