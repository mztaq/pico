import { describe, it, expect } from 'vitest';
import { legacyInstaller } from './LegacyDesktopUpdate';

const native = { __TAURI_INTERNALS__: {} };
const asset = { signature: 'signed', url: 'https://picompiler.pages.dev/downloads/Pico_x64-setup.exe' };
const manifest = { version: '0.2.100', platforms: { 'windows-x86_64': asset, 'darwin-x86_64': asset, 'linux-x86_64': asset } };
describe('one-time desktop updater migration', () => {
  it('offers the existing desktop installation its platform-specific installer', () => {
    expect(legacyInstaller(native, 'Windows NT 10.0', manifest)).toBe('/downloads/Pico_x64-setup.exe');
    expect(legacyInstaller(native, 'Macintosh', manifest)).toBe('/downloads/Pico_universal.dmg');
    expect(legacyInstaller(native, 'Linux x86_64', manifest)).toBe('/downloads/Pico_amd64.AppImage');
  });
  it('does not prompt browsers, mobile users, or native updater builds', () => {
    expect(legacyInstaller({}, 'Windows', manifest)).toBeNull();
    expect(legacyInstaller({ ...native, __PICO_NATIVE_UPDATER__: true }, 'Windows', manifest)).toBeNull();
    expect(legacyInstaller(native, 'Linux Android', manifest)).toBeNull();
  });
  it('does not offer unpublished or unsigned manifests', () => {
    expect(legacyInstaller(native, 'Windows', { version: '0.1.0' })).toBeNull();
    expect(legacyInstaller(native, 'Windows', { version: '0.2.100', platforms: {} })).toBeNull();
  });
});
