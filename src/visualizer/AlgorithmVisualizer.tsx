import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shuffle, Volume2, VolumeX } from 'lucide-react';
import { soundEnabled, setSoundEnabled, onSoundChange, prepareAlgorithmAudio, playAlgorithmTone, playCue } from '../app/sound';
import { loadSettings } from '../storage/settings';
import { cssVariables, getTheme, contrastRatio } from '../app/themes';
import { WorkspaceFluidBackground } from '../app/components/WorkspaceFluidBackground';
import { highlightPseudocode } from '../app/components/HighlightedCode';
import { ALGORITHM_INFO, createVisualizationFrames, createRandomValues, ARRAY_SIZES, playbackForSize, type AlgorithmId } from './sorting';
import './algorithm-visualizer.css';

type CodePart = ReturnType<typeof highlightPseudocode>[number];

function AlgorithmCode({ code, activeLines, name }: { code: string; activeLines: readonly number[]; name: string }) {
  const lines = useMemo(() => {
    const result: CodePart[][] = [[]];
    for (const part of highlightPseudocode(code, 'python')) {
      const pieces = part.text.split('\n');
      pieces.forEach((piece, index) => {
        if (index > 0) result.push([]);
        if (piece) result[result.length - 1]!.push({ ...part, text: piece });
      });
    }
    return result;
  }, [code]);
  return <pre className="algorithm-code" aria-label={`${name} Python example`}><code className="highlighted-code">{lines.map((line, index) => <span key={index} className={`algorithm-code-line${activeLines.includes(index) ? ' is-active' : ''}`} data-line={index + 1}>{line.map((part, partIndex) => part.className ? <span key={partIndex} className={part.className}>{part.text}</span> : part.text)}{index < lines.length - 1 ? '\n' : ''}</span>)}</code></pre>;
}

export function AlgorithmVisualizer({ onHome }: { onHome: () => void }) {
  const [theme, setTheme] = useState(() => getTheme(loadSettings().theme));
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('bubble');
  const [values, setValues] = useState(() => createRandomValues());
  const [target, setTarget] = useState(50);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [manual, setManual] = useState(false);
  const [sound, setSound] = useState(soundEnabled);
  const lastAudioTime = useRef(-Infinity);
  const isSort = algorithm === 'bubble' || algorithm === 'selection' || algorithm === 'insertion';
  const frames = useMemo(() => createVisualizationFrames(values, algorithm, target), [values, algorithm, target]);
  const { interval, batch, motion } = playbackForSize(values.length, frames.length);
  const frame = frames[Math.min(step, frames.length - 1)]!;
  const done = step >= frames.length - 1;
  const info = ALGORITHM_INFO[algorithm];
  const progress = Math.min(100, Math.round(step / Math.max(1, frames.length - 1) * 100));
  const lastTrace = useRef({ frames, step });
  const totals = useMemo(() => {
    const comparisons = new Uint32Array(frames.length);
    const moves = new Uint32Array(frames.length);
    for (let i = 1; i < frames.length; i++) {
      comparisons[i] = comparisons[i - 1]! + Number(frames[i]?.operation === 'compare');
      moves[i] = moves[i - 1]! + Number(frames[i]?.operation === 'move');
    }
    return { comparisons, moves };
  }, [frames]);
  const traceIndex = Math.min(step, frames.length - 1);
  const metrics = { comparisons: totals.comparisons[traceIndex]!, moves: totals.moves[traceIndex]! };
  // Keep DOM nodes in identity order; each node moves to its current position.
  const bars = Array.from(frame.values, (value, index) => ({ value, index, id: frame.ids?.[index] ?? index })).sort((a, b) => a.id - b.id);
  const active = new Set(frame.active);
  const sorted = new Set(frame.sorted);

  useEffect(() => onSoundChange(setSound), []);

  function enableAudio() {
    if (sound) prepareAlgorithmAudio();
  }

  useEffect(() => {
    const previous = lastTrace.current;
    lastTrace.current = { frames, step };
    if (!sound || document.hidden || previous.frames !== frames || previous.step === step || step === 0) return;
    if (done) { playCue('success'); return; }
    const now = performance.now();
    if (playing && now - lastAudioTime.current < 32) return;
    lastAudioTime.current = now;
    // At turbo speed, use one representative note per audible update.
    const notes = Array.from(frame.active).slice(0, batch > 1 ? 1 : 2);
    notes.forEach(index => playAlgorithmTone(frame.values[index]!, frame.operation === 'move', batch > 1 ? .035 : Math.min(.09, interval / 1000 * .75), notes.length));
  }, [sound, frames, step, frame, interval, batch, done, playing]);

  useEffect(() => {
    const syncTheme = () => setTheme(getTheme(loadSettings().theme));
    window.addEventListener('pico:settings-saved', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('pico:settings-saved', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);
  useEffect(() => { setStep(0); setPlaying(false); setManual(false); }, [algorithm, values, target]);
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (done) { setPlaying(false); return; }
    // Synchronize updates with painting and cap the React playback loop at 60 Hz.
    // CSS transform transitions interpolate positions between these snapshots.
    const displayInterval = 1000 / 60;
    const playbackInterval = Math.max(interval, displayInterval);
    let previousTime = performance.now();
    let previousUpdate = previousTime;
    let budget = 0;
    let animation = 0;
    function tick(now: number) {
      animation = window.requestAnimationFrame(tick);
      budget = Math.min(playbackInterval * 2, budget + Math.max(0, now - previousTime));
      previousTime = now;
      if (budget < playbackInterval - .5 || now - previousUpdate < displayInterval - .5) return;
      budget = Math.max(0, budget - playbackInterval);
      previousUpdate = now;
      setStep(current => Math.min(current + batch, frames.length - 1));
    }
    animation = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animation);
  }, [playing, frames, interval, batch, done]);

  function reset(nextValues = values) { setManual(false); setPlaying(false); setValues(nextValues); setStep(0); }
  function changeSize(size: number) { reset(createRandomValues(size)); }
  function togglePlayback() { setManual(false); if (!playing) enableAudio(); if (done) { setStep(0); setPlaying(true); } else setPlaying(value => !value); }
  function advance(amount: number) { enableAudio(); setManual(true); setPlaying(false); setStep(current => Math.max(0, Math.min(current + amount, frames.length - 1))); }

  return <div className="pico-app algorithm-app workspace-fluid-surface" data-pico-theme={theme.id} data-high-contrast={theme.highContrast ? 'true' : undefined} style={{ ...cssVariables(theme), '--on-accent': contrastRatio('#ffffff', theme.accent) >= contrastRatio('#000000', theme.accent) ? '#ffffff' : '#000000' } as React.CSSProperties}>
    <WorkspaceFluidBackground theme={theme}/>
    <header className="topbar pico-appbar algorithm-topbar">
      <div className="pico-appbar-lead">
        <button className="toolbar-button home-button" type="button" aria-label="Go to home screen" onClick={onHome}><ArrowLeft size={16}/></button>
        <button type="button" className="brand-lockup pico-brand-home" aria-label="Pico, back to Workspaces" onClick={onHome}><img className="brand-mark" src="/pico-logo.svg" alt="" width="26" height="26"/><span>Pico<span className="brand-period">.</span></span></button>
      </div>
      <div className="topbar-spacer"/>
    </header>
    <main className="algorithm-page-scroll" aria-label="Algorithm Visualizer">
      <div className="algorithm-content">
        <div className="algorithm-toolbar" role="toolbar" aria-label="Algorithm controls">
          <div className="algorithm-toolbar-main">
            <select aria-label="Algorithm" value={algorithm} onChange={event => setAlgorithm(event.target.value as AlgorithmId)}>
              <optgroup label="IGCSE algorithms">
                {(['linear-search', 'bubble', 'total', 'count', 'maximum', 'minimum', 'average'] as AlgorithmId[]).map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
              </optgroup>
              <optgroup label="Other sorting algorithms">
                {(['selection', 'insertion'] as AlgorithmId[]).map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
              </optgroup>
            </select>
            <select aria-label="Array size" value={values.length} onChange={event => changeSize(Number(event.target.value))}>{ARRAY_SIZES.map(size => <option key={size} value={size}>{size} bars</option>)}</select>
            {(algorithm === 'linear-search' || algorithm === 'count') && <label className="algorithm-target-label">{algorithm === 'linear-search' ? 'Search for' : 'Count ≥'}<input aria-label={algorithm === 'linear-search' ? 'Search target' : 'Count threshold'} type="number" min="10" max="99" value={target} onChange={event => setTarget(Math.max(10, Math.min(99, Number(event.target.value) || 10)))}/></label>}
          </div>
          <div className="algorithm-toolbar-actions">
            <button type="button" className="algorithm-play" onClick={togglePlayback}>{playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}{playing ? 'Pause' : done ? 'Run again' : step ? 'Resume' : 'Run'}</button>
            <button type="button" className="algorithm-quiet-button" aria-label="Previous step" disabled={step === 0} onClick={() => advance(-1)}><ChevronLeft size={17}/> Back</button>
            <button type="button" className="algorithm-quiet-button" aria-label="Next step" disabled={done} onClick={() => advance(1)}><ChevronRight size={17}/> Step</button>
            <span className="algorithm-toolbar-divider" aria-hidden="true"/>
            <button type="button" className="algorithm-quiet-button algorithm-icon-button" title="New values" aria-label="New values" onClick={() => reset(createRandomValues(values.length))}><Shuffle size={17}/></button>
            <button type="button" className="algorithm-quiet-button algorithm-icon-button" title="Reset" aria-label="Reset" onClick={() => reset()}><RotateCcw size={17}/></button>
            <button type="button" className="algorithm-quiet-button algorithm-icon-button algorithm-sound" title={sound ? 'Mute sound' : 'Enable sound'} aria-label={sound ? 'Mute sound' : 'Enable sound'} aria-pressed={sound} onClick={() => setSoundEnabled(!sound)}>{sound ? <Volume2 size={17}/> : <VolumeX size={17}/>}</button>
          </div>
        </div>
        <div className="algorithm-workspace">
          <section className="algorithm-card" aria-label="Algorithm visualization">
            <div className="algorithm-chart" role="img" aria-label={`Array values: ${frame.values.join(', ')}. Step ${step + 1} of ${frames.length}.${manual ? ' ' + frame.label : ''}`}>
              <div className={`algorithm-bars${done && isSort ? ' is-complete' : ''}`} data-dense={values.length > 32 ? 'true' : undefined} data-ultra-dense={values.length > 128 ? 'true' : undefined} style={{ '--bar-duration': `${playing ? motion : 180}ms` } as React.CSSProperties}>
                {bars.map(({ value, index, id }) => <div data-bar-id={id} data-position={index} className={`algorithm-bar${active.has(index) ? ' is-active' : ''}${sorted.has(index) ? ' is-sorted' : ''}${frame.operation === 'move' && active.has(index) ? ' is-moving' : ''}`} key={id} style={{ height: `${value}%`, left: 0, width: `${100 / bars.length}%`, transform: `translateX(${index * 100}%)`, '--sweep-delay': `${index / Math.max(1, bars.length - 1) * 550}ms` } as React.CSSProperties}>{values.length <= 32 && <span>{value}</span>}</div>)}
              </div>
              {values.length <= 32 && <div className="algorithm-indexes" aria-hidden="true">{Array.from(frame.values, (_, index) => <span key={index}>{index + 1}</span>)}</div>}
              <div className="algorithm-legend"><span><i className="legend-active"/>Active</span>{isSort && <span><i className="legend-move"/>Moving</span>}<span><i className="legend-sorted"/>{isSort ? 'Sorted' : 'Marked'}</span></div>
            </div>
            {manual && <div className="algorithm-step-message" aria-live="polite">{frame.label}</div>}
            <div className="algorithm-status">
              <span className="algorithm-step-count">Step {Math.min(step + 1, frames.length)} / {frames.length}</span>
              <div className="algorithm-progress" role="progressbar" aria-label="Execution progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div style={{ width: `${progress}%` }}/></div>
              <span className="algorithm-status-result">{done && <Check size={15}/>} {done ? 'Complete' : `${progress}%`}</span>
            </div>
          </section>
          <section className="algorithm-explainer" aria-label="Algorithm reference">
            <h2>{info.name}</h2>
            <p>{info.description}</p>
            {isSort && <div className="algorithm-metrics"><span><strong>{metrics.comparisons.toLocaleString('en-US')}</strong> comparisons</span><span><strong>{metrics.moves.toLocaleString('en-US')}</strong> {algorithm === 'insertion' ? 'moves' : 'swaps'}</span></div>}
            {frame.variables.length > 0 && <div className="algorithm-variables" aria-label="Current variable values">{frame.variables.map(variable => <code key={variable}>{variable}</code>)}</div>}
            <AlgorithmCode code={info.python} activeLines={frame.codeLines ?? []} name={info.name}/>
            <div className="algorithm-complexity" aria-label="Algorithm complexity">{info.complexity}</div>
          </section>
        </div>
      </div>
    </main>
  </div>;
}
