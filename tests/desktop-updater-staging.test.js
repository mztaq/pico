import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
const names=['Pico_x64-setup.exe','Pico_universal.dmg','Pico_amd64.AppImage','Pico_universal.app.tar.gz'];
describe('signed release staging',()=>{
 it('stages platform manifests and rejects a mismatched binary',()=>{
  const dir=mkdtempSync(join(tmpdir(),'pico-update-'));
  try {
   const source=join(dir,'release'),out=join(dir,'out');mkdirSync(source);
   for(const [i,name] of names.entries())writeFileSync(join(source,name),Buffer.alloc(100001,i+1));
   for(const name of [names[0],names[2],names[3]])writeFileSync(join(source,name+'.sig'),'c2lnbmF0dXJl');
   execFileSync(process.execPath,['scripts/create-desktop-update-manifest.mjs',source],{env:{...process.env,GITHUB_RUN_NUMBER:'100'}});
   execFileSync(process.execPath,['scripts/stage-desktop-downloads.mjs',source,out]);
   const latest=JSON.parse(readFileSync(join(out,'latest.json'),'utf8'));
   expect(latest.version).toBe('0.2.100');
   expect(latest.platforms['darwin-aarch64']).toEqual(latest.platforms['darwin-x86_64']);
   expect(latest.platforms['windows-x86_64'].url).toContain('?v=0.2.100');
   expect(JSON.parse(readFileSync(join(out,'manifest.json'),'utf8')).files[names[3]].version).toBe('0.2.100');
   writeFileSync(join(source,names[0]),Buffer.alloc(100001,42));
   expect(()=>execFileSync(process.execPath,['scripts/stage-desktop-downloads.mjs',source,out],{stdio:'pipe'})).toThrow();
  } finally {rmSync(dir,{recursive:true,force:true});}
 });
});
