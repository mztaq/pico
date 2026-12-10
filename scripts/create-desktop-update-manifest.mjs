import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const directory = process.argv[2] || 'release-staging';
const run = Number(process.env.GITHUB_RUN_NUMBER);
if (!Number.isSafeInteger(run) || run < 1 || run > 65535) throw new Error('Invalid release run number');
const version = '0.2.' + run;
const names = ['Pico_x64-setup.exe','Pico_universal.dmg','Pico_amd64.AppImage','Pico_universal.app.tar.gz'];
const expected = [...names, ...[names[0],names[2],names[3]].map(name => name + '.sig')].sort();
const actual = (await readdir(directory)).sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Unexpected signed release files: ' + actual.join(', '));
const hashes = {};
for (const name of names) {
  const bytes = await readFile(join(directory, name));
  if (bytes.length < 100000) throw new Error('Invalid binary size: ' + name);
  hashes[name] = createHash('sha256').update(bytes).digest('hex');
}
async function payload(name) {
  const signature = (await readFile(join(directory, name + '.sig'), 'utf8')).trim();
  if (!signature || !/^[A-Za-z0-9+/=]+$/.test(signature)) throw new Error('Invalid Tauri signature: ' + name);
  return { signature, url: 'https://picompiler.pages.dev/downloads/' + name + '?v=' + version };
}
const mac = await payload(names[3]);
const latest = { version, notes: 'Pico desktop improvements', pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': await payload(names[0]), 'linux-x86_64': await payload(names[2]), 'darwin-x86_64': mac, 'darwin-aarch64': mac }, hashes };
await writeFile(join(directory, 'Pico_latest.json'), JSON.stringify(latest, null, 2) + '\n');
