import { readFile, writeFile } from 'node:fs/promises';
const key = process.env.PICO_UPDATER_PUBLIC_KEY?.trim();
const run = Number(process.env.GITHUB_RUN_NUMBER);
if (!key || !Number.isSafeInteger(run) || run < 1 || run > 65535) throw new Error('Missing public key or invalid release run number');
const version = '0.2.' + run;
const path = 'src-tauri/tauri.conf.json';
const config = JSON.parse(await readFile(path, 'utf8'));
config.version = version;
config.bundle.createUpdaterArtifacts = true;
config.plugins = { ...config.plugins, updater: {
  pubkey: key, endpoints: ['https://picompiler.pages.dev/download-assets/latest.json'],
  windows: { installMode: 'passive' },
}};
await writeFile(path, JSON.stringify(config, null, 2) + '\n');
const cargoPath = 'src-tauri/Cargo.toml';
const cargo = await readFile(cargoPath, 'utf8');
await writeFile(cargoPath, cargo.replace(/^version = "[^"]+"/m, 'version = "' + version + '"'));
console.log('Preparing signed Pico ' + version);
