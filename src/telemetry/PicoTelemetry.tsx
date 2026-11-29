import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './cookie-consent.css';
import '../styles/consent.css';
import { BarChart3, Cookie, Lock, SlidersHorizontal, X } from 'lucide-react';
import { loadSettings } from '../storage/settings';
import { attributeSeconds, buildUsageBatch, acknowledgeUsageBatch, type UsageBatch } from './usage-batches';

type Choice = { analytics: boolean; preferences: boolean };
const KEY = 'pico.consent.v1';
const workspaces: Record<string,string> = {
  'Pico | Logic Sim': 'logic',
  'Pico | Python Compiler': 'python',
  'Pico | Pseudocode Compiler': 'pseudocode',
  'Pico | Flowchart Builder': 'flowchart',
  'Pico | CPU Studio': 'cpu',
  'Pico | Binary Lab': 'binary',
  'Pico | Traffic Storm': 'traffic',
  'Pico | SQL Playground': 'sql',
  'Pico | Algorithm Visualizer': 'algorithm',
};

async function post(path: string, value: unknown) {
  const response = await fetch(path, {
    method:'POST', credentials:'same-origin',
    headers:{'content-type':'application/json'},
    body:JSON.stringify(value),
  });
  if (!response.ok) throw new Error('Unable to save Pico privacy settings.');
  return response.json();
}
function storedChoice(): Choice | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Choice | null;
    return data && typeof data.analytics === 'boolean' && typeof data.preferences === 'boolean' ? data : null;
  } catch { return null; }
}
export function PicoTelemetry() {
  const [choice,setChoice] = useState<Choice | null>(()=>storedChoice());
  const [editing,setEditing] = useState(false);
  const [isHome,setIsHome] = useState(() => document.title === 'Pico | Home');
  const [draft,setDraft] = useState<Choice>(()=>storedChoice() ?? {analytics:false,preferences:false});
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const lastActivity = useRef(Date.now());
  const bannerRef = useRef<HTMLElement>(null);
  const bannerVisible = isHome && !choice && !editing;

  // A fixed consent bar must reduce the usable home viewport by its real height.
  useLayoutEffect(() => {
    if (!bannerVisible || !bannerRef.current) return;
    const banner = bannerRef.current;
    const measure = () => document.documentElement.style.setProperty('--pico-cookie-banner-height', `${Math.ceil(banner.getBoundingClientRect().height)}px`);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(banner);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      document.documentElement.style.removeProperty('--pico-cookie-banner-height');
    };
  }, [bannerVisible, error]);

  useEffect(() => {
    if (!choice?.analytics) return;
    let closed = false;
    const totals = new Map<string, number>();
    const totalsKey = 'pico.usage.totals.v1';
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(totalsKey) || '[]');
      if (Array.isArray(saved)) for (const entry of saved) {
        if (Array.isArray(entry) && typeof entry[0] === 'string' &&
            Object.values(workspaces).includes(entry[0]) &&
            typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= 0) totals.set(entry[0], entry[1]);
      }
    } catch { /* Storage may be disabled. */ }
    const persistTotals = () => {
      try { localStorage.setItem(totalsKey, JSON.stringify([...totals])); } catch { /* Memory fallback. */ }
    };
    const pendingKey = 'pico.usage.pending.v1';
    let pending: UsageBatch | null = null;
    try {
      const saved = localStorage.getItem(pendingKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && 'batchId' in parsed && 'entries' in parsed &&
            typeof parsed.batchId === 'string' && Array.isArray(parsed.entries)) pending = parsed as UsageBatch;
      }
    } catch { /* Storage unavailable, keep the in-memory batch. */ }
    let posting = false;
    let retryAfter = 0;
    let drainTimer: number | undefined;
    const scheduleDrain = (delay = 3000) => {
      window.clearTimeout(drainTimer);
      if (!closed && navigator.onLine) drainTimer = window.setTimeout(() => void flush(), delay);
    };
    let lastTick = performance.now();
    let activeWorkspace = workspaces[document.title] ?? null;

    const totalSeconds = () => [...totals.values()].reduce((a,b) => a+b,0);
    const record = () => {
      const current = performance.now();
      const delta = Math.min(2,Math.max(0,(current-lastTick)/1000));
      lastTick = current;
      if (activeWorkspace && !document.hidden && document.hasFocus() &&
          Date.now()-lastActivity.current < 120000) {
        attributeSeconds(totals,activeWorkspace,delta);
        persistTotals();
      }
    };
    const flush = async (keepalive = false) => {
      if (closed || posting || Date.now() < retryAfter) return;
      if (!pending) pending=buildUsageBatch(totals,crypto.randomUUID());
      if (!pending) return;
      try { localStorage.setItem(pendingKey, JSON.stringify(pending)); } catch { /* Memory retry still works. */ }
      const batch = pending;
      posting=true;
      try {
        const response=await fetch('/api/usage',{
          method:'POST',credentials:'same-origin',keepalive,
          headers:{'content-type':'application/json'},
          body:JSON.stringify(batch),
        });
        if (!response.ok) {
          retryAfter = Date.now() + (response.status===429 ? 60000 : 10000);
          throw new Error('Usage sync failed');
        }
        if (closed) return;
        acknowledgeUsageBatch(totals,batch);
        persistTotals();
        pending=null;
        try { localStorage.removeItem(pendingKey); } catch { /* Storage unavailable. */ }
        if (totalSeconds() >= 1) scheduleDrain();
      } catch {
        // Retain the same batch identifier, so a retry cannot count twice.
      } finally {posting=false;}
    };
    const syncWorkspace = () => {
      record();
      const next = workspaces[document.title] ?? null;
      if(next!==activeWorkspace) {
        activeWorkspace=next;
        if(totalSeconds()>=5) void flush();
      }
    };
    const title=document.querySelector('title');
    const observer=new MutationObserver(syncWorkspace);
    if(title) observer.observe(title,{childList:true,characterData:true,subtree:true});
    const noteActivity=()=>{lastActivity.current=Date.now();};
    for(const type of ['pointerdown','keydown','wheel']) {
      window.addEventListener(type,noteActivity,{passive:true});
    }
    const onVisibility = () => {
      record();
      if(document.hidden) void flush(true);
      lastTick=performance.now();
    };
    document.addEventListener('visibilitychange',onVisibility);
    const onPageHide=()=>{record();void flush(true);};
    window.addEventListener('pagehide',onPageHide);
    const onOnline = () => { retryAfter = 0; void flush(); };
    window.addEventListener('online',onOnline);
    // Resume persisted usage immediately when the user reopens Pico online.
    if (pending || totalSeconds() >= 1) void flush();
    const timer=window.setInterval(()=>{
      record();
      if(totalSeconds()>=30) void flush();
    },1000);
    return ()=>{
      closed=true;
      window.clearInterval(timer);
      window.clearTimeout(drainTimer);
      observer.disconnect();
      document.removeEventListener('visibilitychange',onVisibility);
      window.removeEventListener('pagehide',onPageHide);
      window.removeEventListener('online',onOnline);
      for(const type of ['pointerdown','keydown','wheel']) window.removeEventListener(type,noteActivity);
    };
  },[choice?.analytics]);

  useEffect(() => {
    if (choice?.analytics) return;
    try {
      localStorage.removeItem('pico.usage.pending.v1');
      localStorage.removeItem('pico.usage.totals.v1');
    } catch { /* Storage unavailable. */ }
  }, [choice?.analytics]);

  // Local settings remain authoritative on this device. Only consented preferences sync.
  useEffect(() => {
    if (!choice?.preferences) return;
    let cancelled = false;
    let timer: number | undefined;
    let lastSent = '';
    let inFlight = false;
    let pending = false;
    const payload = () => {
      const settings = loadSettings();
      return JSON.stringify({
        theme: settings.theme,
        lastWorkspace: workspaces[document.title] ?? null,
        settings,
      });
    };
    const upload = async () => {
      if (cancelled || inFlight) { pending = true; return; }
      const serialized = payload();
      if (serialized === lastSent) return;
      inFlight = true;
      try {
        const response = await fetch('/api/preferences', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {'content-type':'application/json'},
          body:serialized,
        });
        if (!response.ok) throw new Error('Preference sync failed');
        if (!cancelled) lastSent = serialized;
      } catch {
        // Keep settings locally and retry on the next settings change.
      } finally {
        inFlight = false;
        if (pending && !cancelled) { pending = false; schedule(); }
      }
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void upload(), 1200);
    };
    const start = async () => {
      let hasLocalSettings = false;
      try { hasLocalSettings = localStorage.getItem('pico.settings.v6') !== null; }
      catch { /* Browser-local storage may be blocked. */ }
      if (!hasLocalSettings) {
        try {
          const response = await fetch('/api/preferences', {credentials:'same-origin',cache:'no-store'});
          if (response.ok) {
            const remote: unknown = await response.json();
            if (cancelled) return;
            if (remote && typeof remote === 'object' && 'settings' in remote) {
              const saved = (remote as {settings:unknown}).settings;
              if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
                // Normalized by loadSettings on the next mount. No code or projects are synced.
                try {
                  localStorage.setItem('pico.settings.v6',JSON.stringify(saved));
                  window.location.reload();
                  return;
                } catch { /* Continue with local defaults */ }
              }
            }
          }
        } catch { /* Offline use remains available */ }
      }
      if (!cancelled) schedule();
    };
    const onSaved = () => schedule();
    window.addEventListener('pico:settings-saved', onSaved);
    window.addEventListener('online', onSaved);
    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('pico:settings-saved',onSaved);
      window.removeEventListener('online',onSaved);
    };
  }, [choice?.preferences]);

  const syncConsent = async (next: Choice) => {
    try {
      await post('/api/cookies', next);
      localStorage.removeItem('pico.consent.pendingSync.v1');
    } catch {
      try { localStorage.setItem('pico.consent.pendingSync.v1', '1'); } catch { /* Keep local consent. */ }
    }
  };
  useEffect(() => {
    const retry = () => {
      if (!navigator.onLine) return;
      try {
        if (localStorage.getItem('pico.consent.pendingSync.v1') !== '1') return;
      } catch { return; }
      const saved = storedChoice();
      if (saved) void syncConsent(saved);
    };
    window.addEventListener('online', retry);
    retry();
    return () => window.removeEventListener('online', retry);
  }, []);
  const save = async (next:Choice) => {
    setBusy(true);setError('');
    try {
      localStorage.setItem(KEY,JSON.stringify(next));
      setChoice(next);setDraft(next);setEditing(false);
      void syncConsent(next);
    } catch {
      setError('Settings could not be saved on this device. Please try again.');
    } finally {setBusy(false);}
  };

  useEffect(() => {
    if (!editing) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setEditing(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [editing, busy]);

  // Consent controls belong to the home screen only. Tracking remains active in workspaces.
  useEffect(() => {
    const update = () => setIsHome(document.title === 'Pico | Home');
    update();
    const title = document.querySelector('title');
    if (!title) return;
    const observer = new MutationObserver(update);
    observer.observe(title,{childList:true,characterData:true,subtree:true});
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isHome) setEditing(false);
  }, [isHome]);

  const openPolicy = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setEditing(false);
    window.history.pushState(window.history.state, '', '/app/cookies');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return <>
    {isHome && choice && !editing && <button className="pico-cookie-reopen" type="button"
      onClick={() => { setDraft(choice); setEditing(true); }} aria-label="Open cookie settings">
      <Cookie size={14} aria-hidden="true" /><span>Cookie Settings</span>
    </button>}

    {isHome && !choice && !editing && <section className="pico-cookie-banner" ref={bannerRef} aria-label="Cookie consent">
      <span className="pico-cookie-banner-icon" aria-hidden="true"><Cookie size={18} /></span>
      <p>
        Optional analytics and preferences use cookies only with your consent. <a href="/app/cookies" onClick={openPolicy}>Cookie Policy</a>
      </p>
      {error && <span className="pico-cookie-error" role="alert">{error}</span>}
      <div className="pico-cookie-actions">
        <button className="pico-cookie-btn pico-cookie-outline" type="button"
          onClick={() => { setDraft({analytics:false, preferences:false}); setEditing(true); }}>
          Cookie Settings
        </button>
        <button className="pico-cookie-btn pico-cookie-neutral" type="button" disabled={busy}
          onClick={() => void save({analytics:false, preferences:false})}>Reject All</button>
        <button className="pico-cookie-btn pico-cookie-primary" type="button" disabled={busy}
          onClick={() => void save({analytics:true, preferences:true})}>Accept All</button>
      </div>
    </section>}

    {isHome && editing && <div className="pico-cookie-overlay"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) setEditing(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="pico-cookie-title"
        aria-describedby="pico-cookie-description" className="pico-cookie-modal">
        <header className="pico-cookie-modal-head">
          <div>
            <span className="pico-cookie-eyebrow">PRIVACY PREFERENCES</span>
            <h2 id="pico-cookie-title">Cookie Settings</h2>
          </div>
          <button className="pico-cookie-close" type="button" disabled={busy}
            onClick={() => setEditing(false)} aria-label="Close cookie settings"><X size={18} aria-hidden="true" /></button>
        </header>
        <p id="pico-cookie-description" className="pico-cookie-description">
          Choose how Pico uses optional cookies. You can update your choices at any time.
        </p>
        <div className="pico-cookie-categories">
          <div className="pico-cookie-category">
            <span className="pico-cookie-icon" aria-hidden="true"><Lock size={16} /></span>
            <div><strong>Strictly Necessary</strong><p>Remember your cookie choices.</p></div>
            <span className="pico-cookie-required">Always active</span>
          </div>
          <label className="pico-cookie-category">
            <span className="pico-cookie-icon" aria-hidden="true"><BarChart3 size={16} /></span>
            <div><strong>Analytics</strong><p>Measure feature usage to improve Pico.</p></div>
            <input aria-label="Allow analytics cookies" type="checkbox" checked={draft.analytics}
              onChange={event => setDraft(v => ({...v, analytics:event.target.checked}))} />
          </label>
          <label className="pico-cookie-category">
            <span className="pico-cookie-icon" aria-hidden="true"><SlidersHorizontal size={16} /></span>
            <div><strong>Preferences</strong><p>Save your settings for future visits in this browser.</p></div>
            <input aria-label="Allow preference cookies" type="checkbox" checked={draft.preferences}
              onChange={event => setDraft(v => ({...v, preferences:event.target.checked}))} />
          </label>
        </div>
        <a className="pico-cookie-policy" href="/app/cookies" onClick={openPolicy}>Cookie Policy →</a>
        {error && <p className="pico-cookie-error" role="alert">{error}</p>}
        <div className="pico-cookie-modal-actions">
          <button className="pico-cookie-btn pico-cookie-outline" type="button" disabled={busy}
            onClick={() => void save({analytics:false, preferences:false})}>Reject All</button>
          <button className="pico-cookie-btn pico-cookie-neutral" type="button" disabled={busy}
            onClick={() => void save(draft)}>Save Preferences</button>
          <button className="pico-cookie-btn pico-cookie-primary" type="button" disabled={busy}
            onClick={() => void save({analytics:true, preferences:true})}>Accept All</button>
        </div>
      </section>
    </div>}
  </>;
}
