import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { loadSettings } from '../../storage/settings';
import { contrastRatio, cssVariables, getTheme } from '../themes';
import { HomeLoading } from './WorkspaceLoading';
import { isPicoDesktopWebview } from '../entry-route';
import './legacy-desktop-update.css';

const CHECK_TIMEOUT_MS = 8000;

function isLegacyDesktop(host: object): boolean {
  const desktop = host as { __PICO_NATIVE_UPDATER__?: unknown; __PICO_STORE_BUILD__?: unknown };
  return isPicoDesktopWebview(host) && desktop.__PICO_NATIVE_UPDATER__ !== true && desktop.__PICO_STORE_BUILD__ !== true;
}

type UpdateManifest = { version?: unknown; platforms?: Record<string, { signature?: unknown; url?: unknown }> };
export function legacyInstaller(host: object, userAgent: string, manifest: UpdateManifest): string | null {
  if (!isLegacyDesktop(host)) return null;
  if (typeof manifest.version !== 'string' || !/^0\.2\.[1-9]\d*$/.test(manifest.version)) return null;
  const os = /Windows/i.test(userAgent) ? 'windows' : /Macintosh|Mac OS X/i.test(userAgent) ? 'darwin' : /Linux/i.test(userAgent) ? 'linux' : null;
  if (!os || /Android|iPhone|iPad/i.test(userAgent)) return null;
  const name = os === 'windows' ? 'Pico_x64-setup.exe' : os === 'darwin' ? 'Pico_universal.dmg' : 'Pico_amd64.AppImage';
  const payload = manifest.platforms?.[os === 'darwin' ? 'darwin-x86_64' : os + '-x86_64'];
  if (typeof payload?.signature !== 'string' || !payload.signature || typeof payload.url !== 'string') return null;
  return '/downloads/' + name;
}

type RequiredUpdate = { href: string; version: string };

function requiredUpdate(manifest: UpdateManifest): RequiredUpdate | null {
  const href = legacyInstaller(window, navigator.userAgent, manifest);
  return href && typeof manifest.version === 'string' ? { href, version: manifest.version } : null;
}

function CriticalUpdateDialog({ notice }: { notice: RequiredUpdate }) {
  const dialog = useRef<HTMLElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  const fallbackLink = useRef<HTMLInputElement>(null);
  const [downloadRequested, setDownloadRequested] = useState(false);
  const publicUrl = 'https://picompiler.pages.dev' + notice.href;
  const [theme] = useState(() => getTheme(loadSettings().theme));
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    // The real workspace is deliberately unmounted. Initialize its saved
    // theme on the root so root-level design tokens resolve correctly.
    const variables = {
      ...cssVariables(theme),
      '--on-accent': contrastRatio('#ffffff', theme.accent) >= contrastRatio('#000000', theme.accent) ? '#ffffff' : '#000000',
      'color-scheme': theme.appearance,
    };
    const previous = Object.keys(variables).map(property => ({
      property,
      value: html.style.getPropertyValue(property),
      priority: html.style.getPropertyPriority(property),
    }));
    const previousTheme = html.getAttribute('data-pico-theme');
    const previousContrast = html.getAttribute('data-high-contrast');
    for (const [property, value] of Object.entries(variables)) html.style.setProperty(property, value);
    html.setAttribute('data-pico-theme', theme.id);
    if (theme.highContrast) html.setAttribute('data-high-contrast', 'true');
    else html.removeAttribute('data-high-contrast');
    const htmlOverflow = html.style.overflow;
    const bodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    dialog.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = htmlOverflow;
      body.style.overflow = bodyOverflow;
      for (const { property, value, priority } of previous) {
        if (value) html.style.setProperty(property, value, priority);
        else html.style.removeProperty(property);
      }
      for (const [attribute, value] of [['data-pico-theme', previousTheme], ['data-high-contrast', previousContrast]] as const) {
        if (value === null) html.removeAttribute(attribute);
        else html.setAttribute(attribute, value);
      }
    };
  }, [theme]);

  return <>
    <div className="legacy-desktop-update-background" aria-hidden="true" inert><HomeLoading /></div>
    <div className="legacy-desktop-update-backdrop">
      <section ref={dialog} tabIndex={-1} className="legacy-desktop-update" role="alertdialog" aria-modal="true"
        aria-labelledby="critical-update-title" aria-describedby="critical-update-description"
        onKeyDown={event => {
          if (event.key === 'Tab' || event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Tab') {
              const controls = [download.current, fallbackLink.current].filter((control): control is HTMLAnchorElement | HTMLInputElement => control !== null);
              const index = controls.findIndex(control => control === document.activeElement);
              const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
              controls[next]?.focus();
            }
          }
        }}>
        <div className="legacy-desktop-update-heading">
          <img className="legacy-desktop-update-logo" src="/pico-logo.svg" alt="" width={48} height={48} />
          <h1 id="critical-update-title">Update Pico</h1>
        </div>
        <p id="critical-update-description">Install the latest version of Pico to continue using the desktop app.</p>
        <div className="legacy-desktop-update-actions">
          {/* Use a regular same-window navigation. The server sends an attachment;
              old embedded webviews may silently ignore HTML download attributes. */}
          <a ref={download} href={notice.href} onClick={() => setDownloadRequested(true)}><Download size={17} aria-hidden="true" />Download update</a>
        </div>
        {downloadRequested && <div className="legacy-desktop-update-fallback">
          <p role="status">If the download did not start, copy this link into your browser.</p>
          <input ref={fallbackLink} type="text" aria-label="Installer download link" value={publicUrl} readOnly onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()} />
        </div>}
      </section>
    </div>
  </>;
}

/** Never mount the app, shortcuts, or other overlays when a required update
 * is known. Current native builds and ordinary browsers bypass this gate.
 */
export function LegacyDesktopUpdate({ children }: { children?: ReactNode }) {
  // Capture connectivity once per page launch. Reconnecting is deliberately
  // not an update trigger: an offline session must not lose its workspace.
  const [checkAtLaunch] = useState(() => isLegacyDesktop(window) && navigator.onLine);
  const [notice, setNotice] = useState<RequiredUpdate | null | undefined>(() =>
    checkAtLaunch ? undefined : null
  );

  useEffect(() => {
    if (!checkAtLaunch) return;
    const abort = new AbortController();
    let settled = false;
    const finish = (next: RequiredUpdate | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('offline', onOffline);
      abort.abort();
      setNotice(next);
    };
    const onOffline = () => finish(null);
    const timer = window.setTimeout(onOffline, CHECK_TIMEOUT_MS);
    window.addEventListener('offline', onOffline);
    if (!navigator.onLine) {
      onOffline();
      return;
    }

    void (async () => {
      try {
        const response = await fetch('/download-assets/latest.json', { cache: 'no-store', signal: abort.signal });
        if (settled) return;
        if (!response.ok || !navigator.onLine) { finish(null); return; }
        const manifest = await response.json() as UpdateManifest;
        if (settled) return;
        finish(navigator.onLine ? requiredUpdate(manifest) : null);
      } catch { finish(null); }
    })();
    return () => {
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('offline', onOffline);
      abort.abort();
    };
  }, [checkAtLaunch]);

  if (notice === undefined) return null;
  if (notice) return <CriticalUpdateDialog notice={notice} />;
  return <>{children}</>;
}
