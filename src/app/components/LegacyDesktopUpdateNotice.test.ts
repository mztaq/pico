// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { getTheme, cssVariables, contrastRatio } from '../themes';
import { LegacyDesktopUpdate } from './LegacyDesktopUpdate';

const manifest = {
  version: '0.2.129',
  platforms: { 'windows-x86_64': {
    signature: 'signed', url: 'https://picompiler.pages.dev/downloads/Pico_x64-setup.exe'
  }}
};
const key = 'pico.desktop.required-update.v1';
const validResponse = () => ({ ok: true, json: async () => manifest });

describe('required legacy desktop update', () => {
  let root: Root;
  let host: HTMLDivElement;
  let original: PropertyDescriptor | undefined;
  let originalUpdater: PropertyDescriptor | undefined;
  const render = () => root.render(createElement(LegacyDesktopUpdate, null,
    createElement('button', { id: 'workspace' }, 'Open workspace')));

  beforeEach(() => {
    original = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
    originalUpdater = Object.getOwnPropertyDescriptor(window, '__PICO_NATIVE_UPDATER__');
    Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
    Reflect.deleteProperty(window, '__PICO_NATIVE_UPDATER__');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT 10.0');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    localStorage.removeItem(key);
    localStorage.removeItem('pico.settings.v6');
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    localStorage.removeItem(key);
    localStorage.removeItem('pico.settings.v6');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(window, '__TAURI_INTERNALS__', original);
    else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
    if (originalUpdater) Object.defineProperty(window, '__PICO_NATIVE_UPDATER__', originalUpdater);
    else Reflect.deleteProperty(window, '__PICO_NATIVE_UPDATER__');
  });

  it('blocks workspace mounting and offers only the required download action', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => validResponse()));
    await act(async () => render());
    const dialog = host.querySelector('[role="alertdialog"]');
    const link = dialog?.querySelector('a');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.querySelector('h1')?.textContent).toBe('Update Pico');
    expect(dialog?.querySelector('#critical-update-description')?.textContent).toBe('Install the latest version of Pico to continue using the desktop app.');
    expect(dialog?.querySelector('.legacy-desktop-update-logo')?.getAttribute('src')).toBe('/pico-logo.svg');
    expect(dialog?.querySelector('.legacy-desktop-update-release')).toBeNull();
    expect(dialog?.querySelector('.legacy-desktop-update-note')).toBeNull();
    expect(dialog?.textContent).not.toContain(manifest.version);
    const background = host.querySelector('.legacy-desktop-update-background');
    expect(background?.hasAttribute('inert')).toBe(true);
    expect(background?.getAttribute('aria-hidden')).toBe('true');
    expect(dialog?.textContent).not.toMatch(/Discord|Later|Skip|Dismiss/i);
    expect(link?.textContent).toBe('Download update');
    expect(link?.getAttribute('href')).toBe('/downloads/Pico_x64-setup.exe');
    expect(link?.hasAttribute('download')).toBe(false);
    expect(dialog?.querySelectorAll('a,button')).toHaveLength(1);
    expect(host.querySelector('#workspace')).toBeNull();
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(dialog);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog?.dispatchEvent(escape);
    expect(document.activeElement).toBe(dialog);
    dialog?.dispatchEvent(tab);
    expect(document.activeElement).toBe(link);
    expect(escape.defaultPrevented).toBe(true);
    expect(tab.defaultPrevented).toBe(true);
    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('uses a normal attachment link and reveals a browser fallback after clicking', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => validResponse()));
    await act(async () => render());
    const dialog = host.querySelector('[role="alertdialog"]');
    const link = dialog?.querySelector('a');
    expect(dialog?.querySelector('input')).toBeNull();
    // Prevent jsdom navigation while allowing the actual React click handler.
    link?.addEventListener('click', event => event.preventDefault());
    await act(async () => { link?.click(); });
    const fallback = dialog?.querySelector('input');
    expect(fallback?.value).toBe('https://picompiler.pages.dev/downloads/Pico_x64-setup.exe');
    expect(fallback?.readOnly).toBe(true);
    expect(host.querySelector('#workspace')).toBeNull();
    link?.focus();
    link?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(fallback);
    fallback?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(link);
  });

  it.each(['catppuccin-mocha', 'github-light', 'everforest', 'high-contrast-red'])(
    'uses the saved %s theme without mounting the workspace', async id => {
      localStorage.setItem('pico.settings.v6', JSON.stringify({ theme: id }));
      const theme = getTheme(id);
      const html = document.documentElement;
      const previousAccent = html.style.getPropertyValue('--accent');
      const previousScheme = html.style.getPropertyValue('color-scheme');
      vi.stubGlobal('fetch', vi.fn(async () => validResponse()));
      await act(async () => render());
      expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
      expect(host.querySelector('#workspace')).toBeNull();
      expect(html.getAttribute('data-pico-theme')).toBe(id);
      expect(html.style.getPropertyValue('--accent')).toBe(theme.accent);
      expect(html.style.getPropertyValue('--accent-fill')).toBe(cssVariables(theme)['--accent-fill']);
      expect(html.style.getPropertyValue('--surface-raised')).toBe(theme.ui.surfaceRaised);
      expect(html.style.getPropertyValue('--text')).toBe(theme.text);
      expect(html.style.getPropertyValue('color-scheme')).toBe(theme.appearance);
      expect(html.style.getPropertyValue('--on-accent')).toBe(contrastRatio('#ffffff', theme.accent) >= contrastRatio('#000000', theme.accent) ? '#ffffff' : '#000000');
      expect(html.hasAttribute('data-high-contrast')).toBe(Boolean(theme.highContrast));
      await act(async () => root.unmount());
      root = createRoot(host);
      expect(html.style.getPropertyValue('--accent')).toBe(previousAccent);
      expect(html.style.getPropertyValue('color-scheme')).toBe(previousScheme);
    }
  );

  it('does not mount workspaces while checking the manifest', async () => {
    let resolve!: (value: ReturnType<typeof validResponse>) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<ReturnType<typeof validResponse>>(done => { resolve = done; })));
    await act(async () => render());
    expect(host.querySelector('#workspace')).toBeNull();
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    await act(async () => resolve(validResponse()));
    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(host.querySelector('#workspace')).toBeNull();
  });

  it('launches offline even if a previous version cached a required update and checks only on reopening', async () => {
    localStorage.setItem(key, JSON.stringify(manifest));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fetcher = vi.fn(async () => validResponse());
    vi.stubGlobal('fetch', fetcher);
    await act(async () => render());
    expect(host.querySelector('#workspace')).not.toBeNull();
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();

    online.mockReturnValue(true);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(host.querySelector('#workspace')).not.toBeNull();
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () => render());
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(host.querySelector('#workspace')).toBeNull();
  });

  it('allows cached workspace access when the network request fails despite an online indicator', async () => {
    localStorage.setItem(key, JSON.stringify(manifest));
    const fetcher = vi.fn(async () => { throw new Error('offline'); });
    vi.stubGlobal('fetch', fetcher);
    await act(async () => render());
    expect(host.querySelector('#workspace')).not.toBeNull();
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not show a late update after connectivity is lost during the launch check', async () => {
    let resolve!: (value: ReturnType<typeof validResponse>) => void;
    const online = vi.spyOn(navigator, 'onLine', 'get');
    const fetcher = vi.fn(() => new Promise<ReturnType<typeof validResponse>>(done => { resolve = done; }));
    vi.stubGlobal('fetch', fetcher);
    await act(async () => render());
    online.mockReturnValue(false);
    await act(async () => { window.dispatchEvent(new Event('offline')); });
    expect(host.querySelector('#workspace')).not.toBeNull();
    online.mockReturnValue(true);
    await act(async () => { window.dispatchEvent(new Event('online')); resolve(validResponse()); });
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(host.querySelector('#workspace')).not.toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not gate Microsoft Store builds', async () => {
    Object.defineProperty(window, '__PICO_STORE_BUILD__', { configurable: true, value: true });
    try {
      const fetcher = vi.fn(async () => validResponse());
      vi.stubGlobal('fetch', fetcher);
      await act(async () => render());
      expect(host.querySelector('#workspace')).not.toBeNull();
      expect(host.querySelector('[role="alertdialog"]')).toBeNull();
      expect(fetcher).not.toHaveBeenCalled();
    } finally { Reflect.deleteProperty(window, '__PICO_STORE_BUILD__'); }
  });

  it('does not gate updater-enabled native builds or browser users', async () => {
    localStorage.setItem(key, JSON.stringify(manifest));
    Object.defineProperty(window, '__PICO_NATIVE_UPDATER__', { configurable: true, value: true });
    const fetcher = vi.fn(async () => validResponse());
    vi.stubGlobal('fetch', fetcher);
    await act(async () => render());
    expect(host.querySelector('#workspace')).not.toBeNull();
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    root = createRoot(host);
    Reflect.deleteProperty(window, '__PICO_NATIVE_UPDATER__');
    Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
    await act(async () => render());
    expect(host.querySelector('#workspace')).not.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
