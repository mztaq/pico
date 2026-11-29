import { describe, expect, it, vi } from 'vitest';
import { createVisualizationFrames } from './sorting';
import { barState, interpolatePosition, traceBarShape } from './AlgorithmBars';

describe('canvas bar rendering', () => {
  it('tracks identity rather than value or position when bars swap', () => {
    const frames = createVisualizationFrames([80, 20, 20], 'bubble');
    const initial = barState(frames[0]!);
    const moved = barState(frames[2]!);
    expect(Array.from(initial.positions)).toEqual([0, 1, 2]);
    expect(Array.from(moved.positions)).toEqual([1, 0, 2]);
    expect(Array.from(moved.values)).toEqual([80, 20, 20]);
    expect(Array.from(moved.marks)).toEqual([3, 3, 0]);
  });
  it('interpolates positions continuously and clamps elapsed time', () => {
    expect(interpolatePosition(0, 5, .5)).toBe(2.5);
    expect(interpolatePosition(2.5, 7, 0)).toBe(2.5);
    expect(interpolatePosition(5, 1, 2)).toBe(1);
    expect(interpolatePosition(5, 1, -1)).toBe(5);
  });
});

it('rounds only the top corners and clamps the radius for narrow bars', () => {
  const mock = { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(), closePath: vi.fn() };
  const context = mock as unknown as CanvasRenderingContext2D;
  traceBarShape(context, 10, 20, 30, 40);
  expect(mock.moveTo).toHaveBeenCalledWith(10, 60);
  expect(mock.quadraticCurveTo.mock.calls).toEqual([[10, 20, 15, 20], [40, 20, 40, 25]]);
  expect(mock.lineTo).toHaveBeenLastCalledWith(40, 60);
  mock.quadraticCurveTo.mockClear();
  traceBarShape(context, 10, 20, 2, 40);
  expect(mock.quadraticCurveTo.mock.calls).toEqual([[10, 20, 11, 20], [12, 20, 12, 21]]);
});
