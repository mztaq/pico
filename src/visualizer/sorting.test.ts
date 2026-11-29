import { describe, expect, it } from 'vitest';
import { ALGORITHM_INFO, createAlgorithmFrames, createSortFrames, createVisualizationFrames, ARRAY_SIZES, SORTING_ALGORITHMS, OTHER_ALGORITHMS, playbackForSize, type SortAlgorithm } from './sorting';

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

describe('algorithm grouping and final results', () => {
  it('groups all nine algorithms exactly once', () => {
    expect(SORTING_ALGORITHMS).toEqual(['bubble', 'selection', 'insertion']);
    expect([...SORTING_ALGORITHMS, ...OTHER_ALGORITHMS].sort()).toEqual(Object.keys(ALGORITHM_INFO).sort());
  });
  it('marks only the first matching search result, and no match on failure', () => {
    const found = createAlgorithmFrames([20, 50, 50, 70], 'linear-search', 50).at(-1)!;
    expect(found.sorted).toEqual([1]);
    expect(found.active).toEqual([]);
    expect(found.variables).toContain('result = 1');
    const missing = createAlgorithmFrames([20, 30], 'linear-search', 50).at(-1)!;
    expect(missing.sorted).toEqual([]);
    expect(missing.active).toEqual([]);
  });
  it('keeps the final maximum and minimum marked rather than active', () => {
    expect(createAlgorithmFrames([20, 80, 10], 'maximum').at(-1)).toMatchObject({ sorted: [1], active: [] });
    expect(createAlgorithmFrames([20, 80, 10], 'minimum').at(-1)).toMatchObject({ sorted: [2], active: [] });
  });
  it('handles empty input without invalid bar indexes or division by zero', () => {
    for (const algorithm of ['average', 'maximum', 'minimum'] as const) {
      expect(createAlgorithmFrames([], algorithm).at(-1)).toMatchObject({ active: [], sorted: [], label: 'No values to process.' });
    }
  });
  it('keeps previous count snapshots unchanged', () => {
    const frames = createAlgorithmFrames([60, 20, 70], 'count', 50);
    expect(frames[1]?.sorted).toEqual([0]);
    expect(frames[2]?.sorted).toEqual([0]);
    expect(frames[3]?.sorted).toEqual([0, 2]);
  });
});

describe('live algorithm values', () => {
  const input = [20, 80, 10, 50];
  it('reports the running total and current value on every step', () => {
    const frames = createAlgorithmFrames(input, 'total');
    expect(frames.map(frame => frame.readout?.value)).toEqual([0, 20, 100, 110, 160, 160]);
    expect(frames[2]?.readout?.current).toBe(80);
    expect(frames.at(-1)?.readout?.current).toBeUndefined();
  });
  it('reports the running average using only processed values', () => {
    const frames = createAlgorithmFrames(input, 'average');
    expect(frames.map(frame => frame.readout?.value)).toEqual([null, 20, 50, 36.67, 40, 40]);
    expect(frames[3]?.readout?.details).toEqual([{ label: 'Total', value: 110 }, { label: 'Items', value: 3 }]);
  });
  it('reports current extrema independently from the value being compared', () => {
    const max = createAlgorithmFrames(input, 'maximum');
    const min = createAlgorithmFrames(input, 'minimum');
    expect(max.map(frame => frame.readout?.value)).toEqual([null, 20, 80, 80, 80, 80]);
    expect(min.map(frame => frame.readout?.value)).toEqual([null, 20, 20, 10, 10, 10]);
    expect(max[3]?.readout?.current).toBe(10);
    expect(max[3]?.sorted).toEqual([1]);
    expect(max[3]?.active).toEqual([2]);
  });
  it('reports count and search results without depending on step messages', () => {
    expect(createAlgorithmFrames(input, 'count', 50).map(frame => frame.readout?.value)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(createAlgorithmFrames(input, 'linear-search', 80).at(-1)?.readout?.value).toBe('Found');
    expect(createAlgorithmFrames(input, 'linear-search', 99).at(-1)?.readout?.value).toBe('Not found');
  });
});

describe('beginner-friendly bubble sort example', () => {
  it('uses i and j loops with an early-exit swap flag', () => {
    const code = ALGORITHM_INFO.bubble.python.split('\n').map(line => line.trim());
    expect(code).toEqual(["for i in range(len(array) - 1):","swapped = False","for j in range(len(array) - 1 - i):","if array[j] > array[j + 1]:","temp = array[j]","array[j] = array[j + 1]","array[j + 1] = temp","swapped = True","if not swapped:","break"]);
    const frames = createAlgorithmFrames([10, 20, 30, 40], 'bubble');
    expect(frames.filter(frame => frame.operation === 'compare')).toHaveLength(3);
    expect(frames.filter(frame => frame.operation === 'move')).toHaveLength(0);
    expect(frames.at(-1)?.values).toEqual([10, 20, 30, 40]);
  });
});

describe('consistent beginner Python examples', () => {
  it('uses array and i consistently across all eight remaining examples', () => {
    const expected = {
  "linear-search": [
    "result = -1",
    "for i in range(len(array)):",
    "    if array[i] == target:",
    "        result = i",
    "        break"
  ],
  "total": [
    "total = 0",
    "for i in range(len(array)):",
    "    total = total + array[i]"
  ],
  "count": [
    "count = 0",
    "for i in range(len(array)):",
    "    if array[i] >= threshold:",
    "        count = count + 1"
  ],
  "maximum": [
    "maximum = array[0]",
    "for i in range(1, len(array)):",
    "    if array[i] > maximum:",
    "        maximum = array[i]"
  ],
  "minimum": [
    "minimum = array[0]",
    "for i in range(1, len(array)):",
    "    if array[i] < minimum:",
    "        minimum = array[i]"
  ],
  "average": [
    "total = 0",
    "for i in range(len(array)):",
    "    total = total + array[i]",
    "average = total / len(array)"
  ],
  "selection": [
    "for i in range(len(array) - 1):",
    "    min_index = i",
    "    for j in range(i + 1, len(array)):",
    "        if array[j] < array[min_index]:",
    "            min_index = j",
    "    if min_index != i:",
    "        temp = array[i]",
    "        array[i] = array[min_index]",
    "        array[min_index] = temp"
  ],
  "insertion": [
    "for i in range(1, len(array)):",
    "    j = i",
    "    while j > 0:",
    "        if array[j - 1] <= array[j]:",
    "            break",
    "        temp = array[j - 1]",
    "        array[j - 1] = array[j]",
    "        array[j] = temp",
    "        j = j - 1"
  ]
};
    for (const algorithm of Object.keys(expected) as (keyof typeof expected)[]) {
      expect(ALGORITHM_INFO[algorithm].python.split('\n')).toEqual(expected[algorithm]);
    }
  });
  it('highlights the correct insertion sort comparison and swap lines', () => {
    const frames = createAlgorithmFrames([80, 20, 50], 'insertion');
    const code = ALGORITHM_INFO.insertion.python.split('\n');
    expect(frames[1]?.codeLines?.map(index => code[index]?.trim())).toEqual(['if array[j - 1] <= array[j]:']);
    expect(frames[2]?.codeLines?.map(index => code[index]?.trim())).toEqual(['temp = array[j - 1]', 'array[j - 1] = array[j]', 'array[j] = temp', 'j = j - 1']);
    expect(frames.at(-1)?.values).toEqual([20, 50, 80]);
  });
  it('highlights the correct selection sort comparisons and swaps', () => {
    const frames = createAlgorithmFrames([80, 20, 50], 'selection');
    const code = ALGORITHM_INFO.selection.python.split('\n');
    expect(frames[1]?.codeLines?.map(index => code[index]?.trim())).toEqual(['if array[j] < array[min_index]:', 'min_index = j']);
    expect(frames.find(frame => frame.operation === 'move')?.codeLines?.map(index => code[index]?.trim())).toEqual(['if min_index != i:', 'temp = array[i]', 'array[i] = array[min_index]', 'array[min_index] = temp']);
    expect(frames.at(-1)?.values).toEqual([20, 50, 80]);
  });
});
