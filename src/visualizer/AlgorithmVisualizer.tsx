import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shuffle, Volume2, VolumeX } from 'lucide-react';
import { loadSettings } from '../storage/settings';
import { cssVariables, getTheme, contrastRatio } from '../app/themes';
import { WorkspaceFluidBackground } from '../app/components/WorkspaceFluidBackground';
import { HighlightedCode } from '../app/components/HighlightedCode';
import { ALGORITHM_INFO, createAlgorithmFrames, createRandomValues, type AlgorithmId } from './sorting';
import './algorithm-visualizer.css';

export function AlgorithmVisualizer({ onHome }: { onHome: () => void }) {
  const [theme, setTheme] = useState(() => getTheme(loadSettings().theme));
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('bubble');
  const [values, setValues] = useState(() => createRandomValues());
  const [target, setTarget] = useState(50);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3);
  const [sound, setSound] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const interval = [800, 400, 180, 80, 35][speed - 1]!;
  const isSort = algorithm === 'bubble' || algorithm === 'selection' || algorithm === 'insertion';
  const frames = useMemo(() => createAlgorithmFrames(values, algorithm, target), [values, algorithm, target]);
  const frame = frames[Math.min(step, frames.length - 1)]!;
  const done = step === frames.length - 1;
  const lastTrace = useRef({ frames, step });
  const metrics = useMemo(() => {
    let comparisons = 0, moves = 0;
    for (let i = 1; i <= Math.min(step, frames.length - 1); i++) {
      if (frames[i]?.operation === 'compare') comparisons++;
      if (frames[i]?.operation === 'move') moves++;
    }
    return { comparisons, moves };
  }, [frames, step]);
  // Keep DOM nodes in identity order; each node moves to its current position.
  const bars = frame.values.map((value, index) => ({ value, index, id: frame.ids?.[index] ?? index })).sort((a, b) => a.id - b.id);

  function enableAudio() {
    if (!sound || typeof window.AudioContext !== 'function') return;
    try {
      audio.current ??= new AudioContext();
      if (audio.current.state === 'suspended') void audio.current.resume().catch(() => {});
    } catch { /* Sound is optional on unsupported devices. */ }
  }

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }, []);

  useEffect(() => {
    const previous = lastTrace.current;
    lastTrace.current = { frames, step };
    const context = audio.current;
    if (!sound || !context || context.state !== 'running' || document.hidden || previous.frames !== frames || previous.step === step || step === 0) return;
    const valuesToPlay = frame.active.slice(0, 2).map(index => frame.values[index]!);
    if (!valuesToPlay.length && !done) return;
    const notes = done ? [44, 63, 84] : valuesToPlay;
    const duration = Math.min(.09, interval / 1000 * .75);
    notes.forEach((value, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + (done ? index * .075 : 0);
      oscillator.type = 'sine';
      oscillator.frequency.value = 150 * Math.pow(2, value / 38);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(frame.operation === 'move' ? .055 : .035, start + .005);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start);
      oscillator.stop(start + duration + .005);
    });
  }, [sound, frames, step, frame, interval, done]);

  useEffect(() => {
    const syncTheme = () => setTheme(getTheme(loadSettings().theme));
    window.addEventListener('pico:settings-saved', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('pico:settings-saved', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);
  useEffect(() => { setStep(0); setPlaying(false); }, [algorithm, values, target]);
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (done) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setStep(current => Math.min(current + 1, frames.length - 1)), interval);
    return () => window.clearTimeout(timer);
  }, [playing, step, frames.length, interval, done]);

  function reset(nextValues = values) { setPlaying(false); setValues(nextValues); setStep(0); }
  function togglePlayback() { if (!playing) enableAudio(); if (done) { setStep(0); setPlaying(true); } else setPlaying(value => !value); }
  function advance(amount: number) { enableAudio(); setPlaying(false); setStep(current => Math.max(0, Math.min(current + amount, frames.length - 1))); }

  return <div className="pico-app algorithm-app workspace-fluid-surface" data-pico-theme={theme.id} data-high-contrast={theme.highContrast ? 'true' : undefined} style={{ ...cssVariables(theme), '--on-accent': contrastRatio('#ffffff', theme.accent) >= contrastRatio('#000000', theme.accent) ? '#ffffff' : '#000000' } as React.CSSProperties}>
    <WorkspaceFluidBackground theme={theme}/>
    <header className="topbar pico-appbar algorithm-topbar">
      <div className="pico-appbar-lead">
        <button className="toolbar-button home-button" type="button" aria-label="Go to home screen" onClick={onHome}><ArrowLeft size={16}/></button>
        <button type="button" className="brand-lockup pico-brand-home" aria-label="Pico, back to Workspaces" onClick={onHome}><img className="brand-mark" src="/pico-logo.svg" alt="" width="26" height="26"/><span>Pico<span className="brand-period">.</span></span></button>
      </div>
      <div className="topbar-spacer"/>
    </header>
    <main className="algorithm-page-scroll">
    <div className="algorithm-content">
      <header className="algorithm-heading"><h1>Algorithm Visualizer</h1></header>
      <div className="algorithm-workspace"><section className="algorithm-card" aria-label="Algorithm visualizer">
        <div className="algorithm-toolbar">
          <label className="algorithm-select-label">Algorithm<select aria-label="Algorithm" value={algorithm} onChange={event => setAlgorithm(event.target.value as AlgorithmId)}>
            <optgroup label="Cambridge IGCSE standard methods">
              {(['linear-search', 'bubble', 'total', 'count', 'maximum', 'minimum', 'average'] as AlgorithmId[]).map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
            </optgroup>
            <optgroup label="Extra sorting practice">
              {(['selection', 'insertion'] as AlgorithmId[]).map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
            </optgroup>
          </select></label>
          {(algorithm === 'linear-search' || algorithm === 'count') && <label className="algorithm-select-label algorithm-target-label">{algorithm === 'linear-search' ? 'Search for' : 'Count values at least'}<input aria-label={algorithm === 'linear-search' ? 'Search target' : 'Count threshold'} type="number" min="10" max="99" value={target} onChange={event => setTarget(Math.max(10, Math.min(99, Number(event.target.value) || 10)))}/></label>}
          <label className="algorithm-select-label algorithm-size-label">Array size <select aria-label="Array size" value={values.length} onChange={event => reset(createRandomValues(Number(event.target.value)))}>{[8, 18, 32, 48, 64].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
          <div className="algorithm-toolbar-actions"><button type="button" className="algorithm-quiet-button" onClick={() => reset(createRandomValues(values.length))}><Shuffle size={15}/> New values</button><button type="button" className="algorithm-quiet-button" onClick={() => reset()}><RotateCcw size={15}/> Reset</button></div>
        </div>
        <div className="algorithm-chart" role="img" aria-label={`Array values: ${frame.values.join(', ')}. Step ${step + 1} of ${frames.length}. ${frame.label}`}>
          <div className="algorithm-bars" data-dense={values.length > 32 ? 'true' : undefined} style={{ '--bar-duration': `${Math.min(260, interval * .8)}ms` } as React.CSSProperties}>
            {bars.map(({ value, index, id }) => <div data-bar-id={id} data-position={index} className={`algorithm-bar${frame.active.includes(index) ? ' is-active' : ''}${frame.sorted.includes(index) ? ' is-sorted' : ''}${frame.operation === 'move' && frame.active.includes(index) ? ' is-moving' : ''}`} key={id} style={{ height: `${value}%`, left: `${index / bars.length * 100}%`, width: `calc(${100 / bars.length}% - var(--bar-gap))` }}><span>{value}</span></div>)}
          </div>
          <div className="algorithm-indexes" data-dense={values.length > 32 ? 'true' : undefined} aria-hidden="true">{frame.values.map((_, index) => <span key={index}>{index + 1}</span>)}</div>
          <div className="algorithm-legend"><span><i/>Unprocessed</span><span><i className="legend-active"/>Active</span>{isSort && <span><i className="legend-move"/>Moving</span>}<span><i className="legend-sorted"/>{isSort ? 'Sorted' : 'Marked'}</span></div>
        </div>
        <div className="algorithm-caption" aria-live="polite"><span className="algorithm-step-count">Step {step + 1} <span>of {frames.length}</span></span><p>{done && <Check size={16}/>} {frame.label}</p></div>
        {frame.variables.length > 0 && <div className="algorithm-variables" aria-label="Current variable values">{frame.variables.map(variable => <code key={variable}>{variable}</code>)}</div>}
        <div className="algorithm-progress"><div style={{ width: `${step / Math.max(1, frames.length - 1) * 100}%` }}/></div>
        <div className="algorithm-controls"><div className="algorithm-step-buttons"><button type="button" aria-label="Previous step" disabled={step === 0} onClick={() => advance(-1)}><ChevronLeft size={18}/></button><button type="button" className="algorithm-play" onClick={togglePlayback}>{playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}{playing ? 'Pause' : done ? 'Run again' : step ? 'Resume' : 'Run'}</button><button type="button" aria-label="Next step" disabled={done} onClick={() => advance(1)}><ChevronRight size={18}/></button></div><label className="algorithm-speed">Speed <input aria-label="Animation speed" type="range" min="1" max="5" value={speed} onChange={event => setSpeed(Number(event.target.value))}/><span>{['Slow','Steady', 'Normal','Fast','Max'][speed - 1]}</span></label><button type="button" className="algorithm-quiet-button algorithm-sound" aria-label={sound ? 'Mute sound' : 'Enable sound'} aria-pressed={sound} onClick={() => { if (!sound && typeof window.AudioContext === 'function') { try { audio.current ??= new AudioContext(); void audio.current.resume().catch(() => {}); } catch { /* Sound unavailable. */ } } setSound(value => !value); }}>{sound ? <Volume2 size={17}/> : <VolumeX size={17}/>} Sound</button></div>
      </section>
      <section className="algorithm-explainer"><div className="algorithm-explainer-copy"><h2>{ALGORITHM_INFO[algorithm].name}</h2><p>{ALGORITHM_INFO[algorithm].description}</p>{isSort && <div className="algorithm-metrics"><div><span>Comparisons</span><strong>{metrics.comparisons}</strong></div><div><span>{algorithm === 'insertion' ? 'Moves' : 'Swaps'}</span><strong>{metrics.moves}</strong></div></div>}<pre className="algorithm-code" aria-label={`${ALGORITHM_INFO[algorithm].name} Python example`}><HighlightedCode language="python" code={ALGORITHM_INFO[algorithm].python}/></pre></div><div className="algorithm-complexity"><span>Complexity</span><strong>{ALGORITHM_INFO[algorithm].complexity}</strong></div></section></div>
    </div>
    </main>
  </div>;
}
