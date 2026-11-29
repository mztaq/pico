import { describe, expect, it } from 'vitest';
import { createVisualizationFrames } from './sorting';
import { barState, interpolatePosition } from './AlgorithmBars';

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
