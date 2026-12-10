import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { isPicoDesktopWebview } from '../entry-route';
import './legacy-desktop-update.css';

const REQUIRED_UPDATE_KEY = 'pico.desktop.required-update.v1';
const CHECK_TIMEOUT_MS = 8000;

function isLegacyDesktop(host: object): boolean {
  return isPicoDesktopWebview(host) && (host as { __PICO_NATIVE_UPDATER__?: unknown }).__PICO_NATIVE_UPDATER__ !== true;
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

function cachedUpdate(): RequiredUpdate | null {
  try {
    const raw = localStorage.getItem(REQUIRED_UPDATE_KEY);
    return raw ? requiredUpdate(JSON.parse(raw) as UpdateManifest) : null;
  } catch { return null; }
}

function CriticalUpdateDialog({ notice }: { notice: RequiredUpdate }) {
  const download = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const htmlOverflow = html.style.overflow;
    const bodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    download.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = htmlOverflow;
      body.style.overflow = bodyOverflow;
    };
  }, []);

  return <div className="legacy-desktop-update-backdrop">
    <section className="legacy-desktop-update" role="alertdialog" aria-modal="true"
      aria-labelledby="critical-update-title" aria-describedby="critical-update-description"
      onKeyDown={event => {
        // This is the only interactive control. Keep keyboard focus inside.
        if (event.key === 'Tab' || event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          download.current?.focus();
        }
      }}>
      <img className="legacy-desktop-update-logo" src="/pico-logo.svg" alt="" width={64} height={64} />
      <div className="legacy-desktop-update-copy">
        <h1 id="critical-update-title">Critical update</h1>
        <p id="critical-update-description">A required update is available. Download and install the latest version of Pico to continue.</p>
      </div>
      <div className="legacy-desktop-update-release">
        <span>Latest version</span>
        <strong>{notice.version}</strong>
      </div>
      <a ref={download} href={notice.href} download><Download size={18} aria-hidden="true" />Download update</a>
      <p className="legacy-desktop-update-note">Close Pico before installing, then reopen it.</p>
    </section>
  </div>;
}

/** Never mount the app, shortcuts, or other overlays when a required update
 * is known. Current native builds and ordinary browsers bypass this gate.
 */
export function LegacyDesktopUpdate({ children }: { children?: ReactNode }) {
  const [notice, setNotice] = useState<RequiredUpdate | null | undefined>(() =>
    isLegacyDesktop(window) ? cachedUpdate() ?? undefined : null
  );

  useEffect(() => {
    if (!isLegacyDesktop(window)) return;
    const abort = new AbortController();
    let active = true;
    const finish = (next: RequiredUpdate | null) => {
      if (active) setNotice(next);
    };
    const fallback = () => finish(cachedUpdate());
    const timer = window.setTimeout(() => {
      abort.abort();
      fallback();
    }, CHECK_TIMEOUT_MS);

    void (async () => {
      try {
        const response = await fetch('/download-assets/latest.json', { cache: 'no-store', signal: abort.signal });
        if (!response.ok) { fallback(); return; }
        const manifest = await response.json() as UpdateManifest;
        if (!active || abort.signal.aborted) return;
        const next = requiredUpdate(manifest);
        if (next) {
          try { localStorage.setItem(REQUIRED_UPDATE_KEY, JSON.stringify(manifest)); } catch { /* storage optional */ }
          finish(next);
        } else {
          fallback();
        }
      } catch { fallback(); }
      finally { window.clearTimeout(timer); }
    })();
    return () => {
      active = false;
      window.clearTimeout(timer);
      abort.abort();
    };
  }, []);

  if (notice === undefined) return null;
  if (notice) return <CriticalUpdateDialog notice={notice} />;
  return <>{children}</>;
}
