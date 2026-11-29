import { describe, expect, it } from 'vitest';
import { ALGORITHM_INFO, createAlgorithmFrames, createSortFrames, createVisualizationFrames, ARRAY_SIZES, playbackForSize, type SortAlgorithm } from './sorting';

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
    const max = playbackForSize(256, 48000);
    expect(max.batch / max.interval * 1000).toBe(16000);
    expect(max.motion).toBeGreaterThan(max.interval);
    expect(playbackForSize(8, 44).batch).toBe(1);
  });
});

describe('automatic playback', () => {
  it('offers 128 and 256 as the two largest array sizes', () => {
    expect(ARRAY_SIZES.slice(-2)).toEqual([128, 256]);
    expect(ARRAY_SIZES).not.toContain(192);
  });
  it('uses progressively faster playback as arrays grow', () => {
    const rates = ARRAY_SIZES.map(size => {
      const { interval, batch } = playbackForSize(size, 48000);
      return batch / interval;
    });
    expect(rates.every((rate, index) => index === 0 || rate > rates[index - 1]!)).toBe(true);
    expect(playbackForSize(96, 6000).interval).toBeGreaterThan(16);
    expect(playbackForSize(128, 12000).interval).toBe(16);
    expect(playbackForSize(256, 48000).batch).toBe(256);
  });
  it('keeps short traces readable rather than skipping to completion', () => {
    expect(playbackForSize(8, 44).batch).toBe(1);
    expect(playbackForSize(256, 257).batch).toBeLessThanOrEqual(2);
    expect(playbackForSize(256, 20).batch).toBe(1);
  });
});

describe('Python execution highlighting', () => {
  it('maps each operation to existing source lines for all nine algorithms', () => {
    for (const algorithm of Object.keys(ALGORITHM_INFO) as (keyof typeof ALGORITHM_INFO)[]) {
      const lines = ALGORITHM_INFO[algorithm].python.split('\n');
      const frames = createVisualizationFrames([80, 20, 50, 10], algorithm, 50);
      expect(frames.some(frame => (frame.codeLines?.length ?? 0) > 0)).toBe(true);
      for (const frame of frames) {
        expect((frame.codeLines ?? []).every(line => line >= 0 && line < lines.length)).toBe(true);
      }
    }
  });
  it('highlights bubble comparison and the atomic swap statement group', () => {
    const frames = createVisualizationFrames([80, 20], 'bubble');
    expect(frames[1]?.codeLines).toEqual([3]);
    expect(frames[2]?.codeLines).toEqual([4, 5, 6, 7]);
    expect(frames.at(-1)?.codeLines).toEqual([]);
  });
});
