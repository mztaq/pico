import { useEffect, useState } from 'react';
import { isPicoDesktopWebview } from '../entry-route';
import './legacy-desktop-update.css';

type UpdateManifest = { version?: unknown; platforms?: Record<string, { signature?: unknown; url?: unknown }> };
export function legacyInstaller(host: object, userAgent: string, manifest: UpdateManifest): string | null {
  if (!isPicoDesktopWebview(host) || (host as { __PICO_NATIVE_UPDATER__?: unknown }).__PICO_NATIVE_UPDATER__ === true) return null;
  if (typeof manifest.version !== 'string' || !/^0\.2\.[1-9]\d*$/.test(manifest.version)) return null;
  const os = /Windows/i.test(userAgent) ? 'windows' : /Macintosh|Mac OS X/i.test(userAgent) ? 'darwin' : /Linux/i.test(userAgent) ? 'linux' : null;
  if (!os || /Android|iPhone|iPad/i.test(userAgent)) return null;
  const name = os === 'windows' ? 'Pico_x64-setup.exe' : os === 'darwin' ? 'Pico_universal.dmg' : 'Pico_amd64.AppImage';
  const payload = manifest.platforms?.[os === 'darwin' ? 'darwin-x86_64' : os + '-x86_64'];
  if (typeof payload?.signature !== 'string' || !payload.signature || typeof payload.url !== 'string') return null;
  return '/downloads/' + name;
}

export function LegacyDesktopUpdate() {
  const [notice, setNotice] = useState<{ version: string; href: string } | null>(null);
  useEffect(() => {
    if (!isPicoDesktopWebview(window) || (window as unknown as { __PICO_NATIVE_UPDATER__?: boolean }).__PICO_NATIVE_UPDATER__) return;
    const abort = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/download-assets/latest.json', { cache: 'no-store', signal: abort.signal });
        if (!response.ok) return;
        const manifest = await response.json() as UpdateManifest;
        const href = legacyInstaller(window, navigator.userAgent, manifest);
        if (abort.signal.aborted || !href || typeof manifest.version !== 'string') return;
        try { if (sessionStorage.getItem('pico.desktop.update.dismissed') === manifest.version) return; } catch { /* storage optional */ }
        setNotice({ href, version: manifest.version });
      } catch { /* offline or the first updater release is not yet published */ }
    })();
    return () => abort.abort();
  }, []);
  if (!notice) return null;
  const dismiss = () => {
    try { sessionStorage.setItem('pico.desktop.update.dismissed', notice.version); } catch { /* storage optional */ }
    setNotice(null);
  };
  return <aside className="legacy-desktop-update" role="status" aria-label="Pico desktop update">
    <strong>Pico update available</strong>
    <p>Install the latest version over your existing copy to get Discord activity and automatic updates. Save your work and close Pico before installing.</p>
    <div><button type="button" onClick={dismiss}>Later</button><a href={notice.href} download onClick={dismiss}>Download update</a></div>
  </aside>;
}
