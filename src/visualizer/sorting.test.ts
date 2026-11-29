import { describe, expect, it } from 'vitest';
import { createAlgorithmFrames, createSortFrames, createVisualizationFrames, PLAYBACK_SPEEDS, recommendedPlaybackSpeed, playbackForSize, type SortAlgorithm } from './sorting';

describe('animated sorting identities', () => {
  const input = [73, 12, 44, 12, 99, 22];
  for (const algorithm of ['bubble', 'selection', 'insertion'] as SortAlgorithm[]) {
    it(`preserves each bar identity and value throughout ${algorithm}`, () => {
      const frames = createSortFrames(input, algorithm);
      for (const frame of frames) {
        expect([...frame.ids!].sort((a, b) => a - b)).toEqual(input.map((_, index) => index));
        expect(frame.values).toEqual(frame.ids!.map(id => input[id]));
      }
      expect(frames.at(-1)?.values).toEqual([...input].sort((a, b) => a - b));
      expect(frames.some(frame => frame.operation === 'move')).toBe(true);
      expect(frames.some(frame => frame.operation === 'compare')).toBe(true);
    });
  }

  it('retains matching count highlights when visiting a nonmatching item', () => {
    const frames = createAlgorithmFrames([70, 20, 80], 'count', 50);
    expect(frames[2]?.sorted).toEqual([0]);
    expect(frames.at(-1)?.sorted).toEqual([0, 2]);
  });
});

describe('large animated arrays and turbo playback', () => {
  it('retains the exact trace and stable identities in compact snapshots', () => {
    for (const algorithm of ['bubble', 'selection', 'insertion'] as const) {
      const input = [51, 12, 51, 99, 10, 12];
      const compact = createVisualizationFrames(input, algorithm);
      const full = createAlgorithmFrames(input, algorithm);
      expect(compact).toHaveLength(full.length);
      compact.forEach((frame, index) => {
        expect(Array.from(frame.values)).toEqual(full[index]!.values);
        expect(Array.from(frame.ids!)).toEqual(full[index]!.ids);
        expect(Array.from(frame.sorted)).toEqual(full[index]!.sorted);
        expect(frame.operation).toEqual(full[index]!.operation);
      });
    }
  });

  it('supports 256 identities without truncating values or positions', () => {
    const input = Array.from({ length: 256 }, (_, index) => 10 + Math.floor(index / 3));
    const frames = createVisualizationFrames(input, 'bubble');
    expect(frames[0]!.values).toBeInstanceOf(Uint16Array);
    expect(Array.from(frames.at(-1)!.values)).toEqual(input);
    expect(frames.at(-1)!.ids?.[255]).toBe(255);
  });

  it('batches turbo steps while keeping nonzero motion duration', () => {
    const max = PLAYBACK_SPEEDS[4];
    expect(max.batch / max.interval * 1000).toBeGreaterThan(1000);
    expect(max.motion).toBeGreaterThan(max.interval);
    expect(PLAYBACK_SPEEDS[0].batch).toBe(1);
  });
});

describe('adaptive playback', () => {
  it('selects Max automatically from 96 bars upwards', () => {
    expect([8, 18, 48, 64, 96, 128, 192, 256].map(recommendedPlaybackSpeed)).toEqual([2, 3, 4, 4, 5, 5, 5, 5]);
  });
  it('does not jump through small arrays even at Max', () => {
    expect(playbackForSize(8, 5, 44).batch).toBe(1);
    expect(playbackForSize(8, 5, 44).interval).toBeGreaterThanOrEqual(100);
    expect(playbackForSize(96, 5, 6000).batch).toBe(8);
    expect(playbackForSize(256, 5, 48000).batch).toBe(64);
    expect(playbackForSize(256, 5, 257).batch).toBeLessThanOrEqual(2);
  });
});
