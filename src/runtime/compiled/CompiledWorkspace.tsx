import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Play, Square, Upload, Trash2 } from 'lucide-react';
import { CodeEditor } from '../../app/components/CodeEditor';
import { WorkspaceFluidBackground } from '../../app/components/WorkspaceFluidBackground';
import { cssVariables, getTheme } from '../../app/themes';
import { loadSettings } from '../../storage/settings';
import { COMPILED_LANGUAGES, MAX_COMPILED_SOURCE, MAX_COMPILED_INPUT, type CompiledLanguage } from './config';
import { runCompiled } from './runner';
import './compiled-workspace.css';

export function loadCompiledSource(language: CompiledLanguage): string {
  try { return localStorage.getItem('pico.compiled.' + language + '.v1') ?? COMPILED_LANGUAGES[language].example; }
  catch { return COMPILED_LANGUAGES[language].example; }
}
export function CompiledWorkspace({ language, onHome }: { language: CompiledLanguage; onHome: () => void }) {
  const info = COMPILED_LANGUAGES[language];
  const [settings, setSettings] = useState(loadSettings);
  const theme = getTheme(settings.theme);
  const [source, setSource] = useState(() => loadCompiledSource(language));
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    window.addEventListener('pico:settings-saved', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('pico:settings-saved', sync); window.removeEventListener('storage', sync); request.current?.abort(); request.current = null; };
  }, []);
  useEffect(() => {
    try { localStorage.setItem('pico.compiled.' + language + '.v1', source); setStorageError(false); }
    catch { setStorageError(true); }
  }, [language, source]);
  async function run() {
    if (request.current) return;
    if (!source.trim()) { setStatus('Enter source code first.'); return; }
    if (source.length > MAX_COMPILED_SOURCE || stdin.length > MAX_COMPILED_INPUT) { setStatus('Source or input exceeds the execution limit.'); return; }
    const controller = new AbortController();
    request.current = controller;
    setRunning(true); setOutput(''); setStatus('Compiling and running…');
    const timer = window.setTimeout(() => controller.abort(), 25000);
    try {
      const result = await runCompiled(language, source, stdin, controller.signal);
      if (request.current !== controller) return;
      const stages = [result.compile, result.run].filter(stage => stage !== undefined);
      setOutput(stages.map(stage => stage.output).filter(Boolean).join('\n'));
      const last = result.run ?? result.compile;
      setStatus(last?.signal ? 'Terminated: ' + last.signal : last?.code === 0 ? 'Finished · ' + result.version : 'Exit code ' + (last?.code ?? 'unknown'));
    } catch (error) {
      if (request.current === controller) setStatus(controller.signal.aborted ? 'Request timed out.' : error instanceof Error ? error.message : 'Execution failed.');
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) { request.current = null; setRunning(false); }
    }
  }
  function stopWaiting() {
    request.current?.abort(); request.current = null; setRunning(false); setStatus('Stopped waiting. Server execution is time-limited.');
  }
  function download() {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = info.filename; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return <div className="pico-app compiled-app workspace-fluid-surface" data-compiled-language={language} data-pico-theme={theme.id} data-high-contrast={theme.highContrast ? 'true' : undefined} style={cssVariables(theme) as React.CSSProperties}>
    <WorkspaceFluidBackground theme={theme} />
    <header className="topbar pico-appbar">
      <div className="pico-appbar-lead">
        <button className="toolbar-button home-button" aria-label="Go to home screen" onClick={onHome}><ArrowLeft size={16}/></button>
        <button className="brand-lockup pico-brand-home" aria-label="Pico, back to Workspaces" onClick={onHome}><img src="/pico-logo.svg" alt="" width="26" height="26"/><span>Pico<span className="brand-period">.</span></span></button>
      </div>
      <div className="topbar-spacer"/>
      <div className="compiled-actions">
        <button className="toolbar-button" onClick={() => fileInput.current?.click()} title="Open source file"><Upload size={16}/> Open</button>
        <button className="toolbar-button" onClick={download}><Download size={16}/> Download</button>
        {running ? <button className="toolbar-button" onClick={stopWaiting}><Square size={16}/> Stop waiting</button> : <button className="toolbar-button compiled-run" onClick={() => void run()}><Play size={16}/> Run</button>}
      </div>
      <input ref={fileInput} type="file" accept={language === 'java' ? '.java' : '.vb'} hidden onChange={async event => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
        if (!file) return;
        if (file.size > MAX_COMPILED_SOURCE) { setStatus('File exceeds the source limit.'); return; }
        try { setSource(await file.text()); } catch { setStatus('Unable to read file.'); }
      }}/>
    </header>
    <main className="compiled-workspace" aria-label={info.title} onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); void run(); } }}>
      <section className="compiled-editor-pane" aria-label="Source code">
        <div className="compiled-pane-heading"><h1>{info.filename}</h1><span>{storageError ? 'Not saved' : 'Saved locally'}</span></div>
        <div className="compiled-editor"><CodeEditor language={language} value={source} onChange={setSource} preferences={settings} theme={theme}/></div>
      </section>
      <section className="compiled-console-pane" aria-label="Console">
        <div className="compiled-pane-heading"><h2>Console</h2><button className="toolbar-button" aria-label="Clear output" onClick={() => { setOutput(''); setStatus(''); }}><Trash2 size={15}/></button></div>
        <div className="compiled-input"><label htmlFor="compiled-stdin">Program input (stdin)</label><textarea id="compiled-stdin" value={stdin} onChange={event => setStdin(event.target.value)} maxLength={MAX_COMPILED_INPUT} placeholder="Enter input before running." spellCheck={false}/></div>
        <pre className="compiled-output" aria-label="Program output" aria-live="polite">{output}</pre>
        <div className="compiled-status" role="status">{status}</div>
        <p className="compiled-notice">Run sends source code and input to Pico's configured compiler server. Internet required.</p>
      </section>
    </main>
  </div>;
}
