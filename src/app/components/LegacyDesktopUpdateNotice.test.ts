// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi } from 'vitest';
import { LegacyDesktopUpdate } from './LegacyDesktopUpdate';

describe('critical legacy desktop update notice', () => {
  it('has only a persistent download action and no skip or dismiss button', async () => {
    const original = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
    Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
    const agent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT 10.0');
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, json: async () => ({
        version: '0.2.100', platforms: { 'windows-x86_64': {
          signature: 'signed', url: 'https://picompiler.pages.dev/downloads/Pico_x64-setup.exe'
        }}
      })
    })));
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => { root.render(createElement(LegacyDesktopUpdate)); });
      const notice = host.querySelector('[role="alert"]');
      expect(notice?.textContent).toContain('Pico critical update');
      expect(notice?.querySelector('a')?.getAttribute('href')).toBe('/downloads/Pico_x64-setup.exe');
      expect(notice?.querySelectorAll('button')).toHaveLength(0);
      expect(notice?.textContent).not.toMatch(/Later|Skip|Dismiss/i);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      agent.mockRestore();
      vi.unstubAllGlobals();
      if (original) Object.defineProperty(window, '__TAURI_INTERNALS__', original);
      else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
    }
  });
});
