import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { soundEnabled, onSoundChange, prepareAlgorithmAudio, playAlgorithmTone, playCue } from '../app/sound';
import { loadSettings } from '../storage/settings';
import { cssVariables, getTheme, contrastRatio } from '../app/themes';
import { WorkspaceFluidBackground } from '../app/components/WorkspaceFluidBackground';
import { highlightPseudocode } from '../app/components/HighlightedCode';
import { ALGORITHM_INFO, createVisualizationFrames, createRandomValues, ARRAY_SIZES, SORTING_ALGORITHMS, OTHER_ALGORITHMS, playbackForSize, type AlgorithmId } from './sorting';
import { AlgorithmBars } from './AlgorithmBars';
import { loadAlgorithmPreferences, saveAlgorithmPreferences } from './preferences';
import './algorithm-visualizer.css';

const FluidBackground = memo(WorkspaceFluidBackground);
const EMPTY_LINES: readonly number[] = [];

type CodePart = ReturnType<typeof highlightPseudocode>[number];

const AlgorithmCode = memo(function AlgorithmCode({ code, activeLines, name }: { code: string; activeLines: readonly number[]; name: string }) {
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
}, (previous, next) => previous.code === next.code && previous.name === next.name && previous.activeLines.length === next.activeLines.length && previous.activeLines.every((line, index) => line === next.activeLines[index]));

export function AlgorithmVisualizer({ onHome }: { onHome: () => void }) {
  const [theme, setTheme] = useState(() => getTheme(loadSettings().theme));
  const [initialPreferences] = useState(loadAlgorithmPreferences);
  const [algorithm, setAlgorithm] = useState<AlgorithmId>(initialPreferences.algorithm);
  const [values, setValues] = useState(() => createRandomValues(initialPreferences.size));
  const size = values.length;
  useEffect(() => { saveAlgorithmPreferences({ algorithm, size }); }, [algorithm, size]);
  const [target, setTarget] = useState(50);
  const [targetDraft, setTargetDraft] = useState('50');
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
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (done) { setPlaying(false); return; }
    // Synchronize updates with painting and cap the React playback loop at 60 Hz.
    // The canvas interpolates positions between these snapshots.
    const displayInterval = 1000 / 60;
    const playbackInterval = Math.max(interval, displayInterval);
    let previousTime = performance.now();
    let budget = 0;
    let animation = 0;
    function tick(now: number) {
      animation = window.requestAnimationFrame(tick);
      budget = Math.min(playbackInterval * 2, budget + Math.max(0, now - previousTime));
      previousTime = now;
      if (budget < playbackInterval - .5) return;
      budget -= playbackInterval;
      setStep(current => Math.min(current + batch, frames.length - 1));
    }
    animation = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animation);
  }, [playing, frames, interval, batch, done]);

  function reset(nextValues = values) { setManual(false); setPlaying(false); setValues(nextValues); setStep(0); }
  function changeSize(size: number) { reset(createRandomValues(size)); }
  function changeAlgorithm(next: AlgorithmId) { reset(); setAlgorithm(next); }
  function changeTarget(raw: string) {
    setTargetDraft(raw);
    const number = Number(raw);
    if (raw.trim() && Number.isInteger(number) && number >= 10 && number <= 99 && number !== target) {
      reset();
      setTarget(number);
    }
  }
  function togglePlayback() { setManual(false); if (!playing) enableAudio(); if (done) { setStep(0); setPlaying(true); } else setPlaying(value => !value); }
  function advance(amount: number) { enableAudio(); setManual(true); setPlaying(false); setStep(current => Math.max(0, Math.min(current + amount, frames.length - 1))); }

  return <div className="pico-app algorithm-app workspace-fluid-surface" data-pico-theme={theme.id} data-high-contrast={theme.highContrast ? 'true' : undefined} style={{ ...cssVariables(theme), '--on-accent': contrastRatio('#ffffff', theme.accent) >= contrastRatio('#000000', theme.accent) ? '#ffffff' : '#000000' } as React.CSSProperties}>
    <FluidBackground theme={theme}/>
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
            <div className="algorithm-select"><select aria-label="Algorithm" value={algorithm} onChange={event => changeAlgorithm(event.target.value as AlgorithmId)}>
              <optgroup label="Sorting">
                {SORTING_ALGORITHMS.map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
              </optgroup>
              <optgroup label="Other algorithms">
                {OTHER_ALGORITHMS.map(id => <option key={id} value={id}>{ALGORITHM_INFO[id].name}</option>)}
              </optgroup>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
            <div className="algorithm-select"><select aria-label="Array size" value={values.length} onChange={event => changeSize(Number(event.target.value))}>{ARRAY_SIZES.map(size => <option key={size} value={size}>{size} bars</option>)}</select><ChevronDown size={15} aria-hidden="true"/></div>
            {(algorithm === 'linear-search' || algorithm === 'count') && <label className="algorithm-target-label">{algorithm === 'linear-search' ? 'Search for' : 'Count ≥'}<input aria-label={algorithm === 'linear-search' ? 'Search target' : 'Count threshold'} type="number" min="10" max="99" value={targetDraft} onChange={event => changeTarget(event.target.value)} onBlur={() => setTargetDraft(String(target))}/></label>}
          </div>
          <div className="algorithm-toolbar-actions">
            <button type="button" className="algorithm-play" onClick={togglePlayback}>{playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}{playing ? 'Pause' : done ? 'Run again' : step ? 'Resume' : 'Run'}</button>
            <button type="button" className="algorithm-quiet-button" aria-label="Previous step" disabled={step === 0} onClick={() => advance(-1)}><ChevronLeft size={17}/> Back</button>
            <button type="button" className="algorithm-quiet-button" aria-label="Next step" disabled={done} onClick={() => advance(1)}><ChevronRight size={17}/> Step</button>
            <span className="algorithm-toolbar-divider" aria-hidden="true"/>
            <button type="button" className="algorithm-quiet-button" title="Generate a new random array" aria-label="New values" onClick={() => reset(createRandomValues(values.length))}><Shuffle size={16}/> New values</button>
            <button type="button" className="algorithm-quiet-button" title="Restore the original array" aria-label="Reset" onClick={() => reset()}><RotateCcw size={16}/> Reset</button>
          </div>
        </div>
        <div className="algorithm-workspace">
          <section className="algorithm-card" aria-label="Algorithm visualization">
            <div className="algorithm-chart" role="img" aria-label={`Array values: ${frame.values.join(', ')}. Step ${step + 1} of ${frames.length}.${manual ? ' ' + frame.label : ''}`}>
              <AlgorithmBars frame={frame} theme={theme} trace={frames} duration={playing ? motion : 180} complete={done && isSort}/>
              {values.length <= 32 && <div className="algorithm-indexes" aria-hidden="true">{Array.from(frame.values, (_, index) => <span key={index}>{index + 1}</span>)}</div>}
            </div>
            {manual && <div className="algorithm-step-message" aria-live="polite">{frame.label}</div>}
          </section>
          <section className="algorithm-explainer" aria-label="Algorithm reference">
            <h2>{info.name}</h2>
            <p>{info.description}</p>
            {isSort && <div className="algorithm-metrics"><span><strong>{metrics.comparisons.toLocaleString('en-US')}</strong> comparisons</span><span><strong>{metrics.moves.toLocaleString('en-US')}</strong> {algorithm === 'insertion' ? 'moves' : 'swaps'}</span></div>}
            {frame.readout && <div className="algorithm-readout" aria-label="Current algorithm values" aria-live={playing ? 'off' : 'polite'}>
              <div className="algorithm-readout-primary"><span>{frame.readout.label}</span><strong>{frame.readout.value ?? '—'}</strong></div>
              {(frame.readout.current !== undefined || !!frame.readout.details?.length) && <div className="algorithm-readout-details">
                {frame.readout.current !== undefined && <span>Current <strong>{frame.readout.current}</strong></span>}
                {frame.readout.details?.map(detail => <span key={detail.label}>{detail.label} <strong>{detail.value}</strong></span>)}
              </div>}
            </div>}
            <AlgorithmCode code={info.python} activeLines={frame.codeLines ?? EMPTY_LINES} name={info.name}/>
          </section>
        </div>
      </div>
    </main>
  </div>;
}
