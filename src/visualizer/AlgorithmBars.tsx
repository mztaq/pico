import { memo, useLayoutEffect, useRef } from 'react';
import { contrastRatio, mix, type PicoTheme } from '../app/themes';
import type { VisualizationFrame } from './sorting';

export type BarState = { positions: Float32Array; values: Float32Array; marks: Uint8Array };

/** Keep each bar attached to its identity, even when values are duplicated. */
export function barState(frame: VisualizationFrame): BarState {
  const count = frame.values.length;
  const positions = new Float32Array(count);
  const values = new Float32Array(count);
  const marks = new Uint8Array(count);
  for (let position = 0; position < count; position++) {
    const id = frame.ids?.[position] ?? position;
    positions[id] = position;
    values[id] = frame.values[position]!;
  }
  for (const position of frame.sorted) marks[frame.ids?.[position] ?? position] = 1;
  for (const position of frame.active) marks[frame.ids?.[position] ?? position] = frame.operation === 'move' ? 3 : 2;
  return { positions, values, marks };
}

export function interpolatePosition(from: number, to: number, fraction: number): number {
  return from + (to - from) * Math.max(0, Math.min(1, fraction));
}

/** Round the upper corners only, keeping the baseline flat. */
export function traceBarShape(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const radius = Math.max(0, Math.min(5, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x, y + height);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height);
  context.closePath();
}

type Props = { frame: VisualizationFrame; theme: PicoTheme; trace: readonly VisualizationFrame[]; duration: number; complete: boolean };
type Renderer = { update(props: Props): void; dispose(): void };

function makeRenderer(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, initial: Props): Renderer {
  let state = barState(initial.frame);
  let from = state.positions.slice();
  let trace = initial.trace;
  let lastFrame = initial.frame;
  let width = 0, height = 0, dpr = 1;
  let start = performance.now();
  let duration = 0;
  let complete = initial.complete;
  let sweepStart = -Infinity;
  let request = 0;
  let disposed = false;
  let theme = initial.theme;
  const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = () => motionPreference?.matches ?? false;
  function palette() {
    const colors = [mix(theme.bg, theme.accent, .86), '#23966f', '#d8a047', theme.accent];
    return { colors, ink: colors.map(color => contrastRatio('#ffffff', color) >= contrastRatio('#000000', color) ? '#ffffff' : '#000000') };
  }
  let paint = palette();

  function positionAt(index: number, now: number) {
    return interpolatePosition(from[index]!, state.positions[index]!, duration ? (now - start) / duration : 1);
  }
  function schedule() {
    if (!disposed && !request) request = window.requestAnimationFrame(draw);
  }
  function draw(now: number) {
    request = 0;
    if (disposed || !width || !height) return;
    context.clearRect(0, 0, width, height);
    const count = state.values.length;
    const slot = width / Math.max(1, count);
    const gap = Math.min(slot * .22, count > 128 ? .5 : count > 32 ? 2 : 5);
    const showValues = count <= 32 && slot >= 24;
    const sweeping = complete && !reduced() && now - sweepStart < 900;
    const moving = now - start < duration;
    if (showValues) {
      context.font = '600 13px ui-monospace, monospace';
      context.textAlign = 'center';
      context.textBaseline = 'top';
    }
    function drawBar(id: number) {
      const mark = state.marks[id]!;
      const position = positionAt(id, now);
      const value = state.values[id]!;
      const h = height * value / 100;
      const left = position * slot + gap / 2;
      const barWidth = Math.max(.25, slot - gap);
      const top = height - h;
      context.fillStyle = paint.colors[mark]!;
      traceBarShape(context, left, top, barWidth, h);
      context.fill();
      if (sweeping && mark === 1) {
        const local = now - sweepStart - state.positions[id]! / Math.max(1, count - 1) * 550;
        if (local > 0 && local < 350) {
          context.fillStyle = 'rgba(170,255,211,' + (.36 * Math.sin(local / 350 * Math.PI)) + ')';
          context.fill();
        }
      }
      if (showValues && h >= 20) {
        context.fillStyle = paint.ink[mark]!;
        context.fillText(String(value), left + barWidth / 2, top + 7);
      }
    }
    // Draw highlighted bars last so crossing bars remain legible.
    for (let id = 0; id < count; id++) if (state.marks[id]! < 2) drawBar(id);
    for (let id = 0; id < count; id++) if (state.marks[id]! >= 2) drawBar(id);
    if (moving || sweeping) schedule();
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width; height = box.height;
    // Bound the backing buffer on high-DPI displays, without scaling down the UI.
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    schedule();
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  window.addEventListener('resize', resize);
  resize();
  return {
    update(next) {
      const now = performance.now();
      const changedTrace = trace !== next.trace;
      const nextState = next.frame === lastFrame ? state : barState(next.frame);
      // Color-only comparisons must not restart an in-progress swap animation.
      const positionsChanged = state.positions.length !== nextState.positions.length || state.positions.some((position, id) => position !== nextState.positions[id]);
      if (changedTrace || state.positions.length !== nextState.positions.length || reduced()) {
        from = nextState.positions.slice();
        duration = 0;
        start = now;
      } else if (positionsChanged) {
        for (let id = 0; id < from.length; id++) from[id] = positionAt(id, now);
        duration = next.duration;
        start = now;
        if (from.every((value, id) => Math.abs(value - nextState.positions[id]!) < .0001)) duration = 0;
      }
      if (next.theme !== theme) { theme = next.theme; paint = palette(); }
      if (next.complete && !complete) sweepStart = now;
      if (!next.complete) sweepStart = -Infinity;
      complete = next.complete;
      trace = next.trace;
      state = nextState;
      lastFrame = next.frame;
      schedule();
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(request);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    },
  };
}

export const AlgorithmBars = memo(function AlgorithmBars(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
    renderer.current?.update(props);
  }, [props]);
  useLayoutEffect(() => {
    const node = canvas.current;
    // DOM-only test environments do not supply a real canvas context.
    if (!node || typeof window.CanvasRenderingContext2D === 'undefined') return;
    const context = node.getContext('2d', { alpha: true });
    if (!context) return;
    const instance = makeRenderer(node, context, latest.current);
    renderer.current = instance;
    return () => { renderer.current = null; instance.dispose(); };
  }, []);
  return <div className="algorithm-bars" data-bar-count={props.frame.values.length} data-renderer="canvas"><canvas ref={canvas} aria-hidden="true"/></div>;
});
