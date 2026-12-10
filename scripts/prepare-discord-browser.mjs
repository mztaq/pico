import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const id = process.argv[2];
if (!id || !/^\d{17,20}$/.test(id) || id === "1580593149003436064") {
  console.error("Usage: node scripts/prepare-discord-browser.mjs YOUR_DISCORD_USER_ID [output-folder]");
  console.error("Use your Discord user ID, not the Pico application ID.");
  process.exit(1);
}
const source = new URL("../integrations/premid/Pico/", import.meta.url);
const output = resolve(process.argv[3] || "discord-browser-local/Pico");
await mkdir(output, { recursive: true });
const metadata = JSON.parse(await readFile(new URL("metadata.template.json", source), "utf8"));
metadata.author.id = id;
await writeFile(resolve(output, "metadata.json"), JSON.stringify(metadata, null, 2) + "\n");
await copyFile(fileURLToPath(new URL("presence.ts", source)), resolve(output, "presence.ts"));
console.log("Load this folder in PreMiD Activity Developer Mode:", output);
