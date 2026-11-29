import { describe, expect, it } from 'vitest';
import { createAlgorithmFrames, createSortFrames, type SortAlgorithm } from './sorting';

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
