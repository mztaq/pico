import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi } from 'vitest';

describe('offline service worker installer routing', () => {
  it.each(['/downloads/Pico_x64-setup.exe', '/downloads/Pico_amd64.AppImage?v=0.2.129', '/download-assets/latest.json'])('leaves %s to the network', path => {
    const listeners = new Map();
    runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
      URL,
      self: {
        location: { origin: 'https://picompiler.pages.dev' },
        addEventListener: (name, handler) => listeners.set(name, handler),
      },
    });
    const respondWith = vi.fn();
    listeners.get('fetch')({
      request: { method: 'GET', mode: 'navigate', url: 'https://picompiler.pages.dev' + path },
      respondWith,
    });
    expect(respondWith).not.toHaveBeenCalled();
  });
});
