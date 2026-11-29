export type SortAlgorithm = 'bubble' | 'selection' | 'insertion';
export type AlgorithmId = 'linear-search' | 'bubble' | 'total' | 'count' | 'maximum' | 'minimum' | 'average' | 'selection' | 'insertion';

export const SORTING_ALGORITHMS = ['bubble', 'selection', 'insertion'] as const satisfies readonly AlgorithmId[];
export const OTHER_ALGORITHMS = ['linear-search', 'total', 'count', 'maximum', 'minimum', 'average'] as const satisfies readonly AlgorithmId[];

export interface AlgorithmReadout {
  label: string;
  value: number | string | null;
  current?: number;
  details?: readonly { label: string; value: number | string }[];
}

export interface AlgorithmFrame {
  readout?: AlgorithmReadout;
  values: number[];
  active: number[];
  sorted: number[];
  label: string;
  variables: string[];
  ids?: number[];
  operation?: 'compare' | 'move' | 'complete';
  /** Zero-based Python example lines represented by this operation. */
  codeLines?: readonly number[];
}

export interface AlgorithmInfo {
  name: string;
  description: string;
  complexity: string;
  python: string;
}

export const ALGORITHM_INFO: Record<AlgorithmId, AlgorithmInfo> = {
  'linear-search': { name: 'Linear search', description: 'Check each item in order until the target is found or the list ends.', complexity: 'O(n) time · O(1) space', python: 'result = -1\nfor index in range(len(data)):\n    if data[index] == target:\n        result = index\n        break' },
  bubble: { name: 'Bubble sort', description: 'Compare neighboring values and move the larger one toward the end.', complexity: 'O(n²) time · O(1) space', python: 'for end in range(len(data) - 1, 0, -1):\n    swapped = False\n    for index in range(end):\n        if data[index] > data[index + 1]:\n            temp = data[index]\n            data[index] = data[index + 1]\n            data[index + 1] = temp\n            swapped = True\n    if not swapped:\n        break' },
  total: { name: 'Totalling', description: 'Add each item to a running total, starting from zero.', complexity: 'O(n) time · O(1) space', python: 'total = 0\nfor value in data:\n    total = total + value' },
  count: { name: 'Counting', description: 'Visit every item and increase a counter when it meets a condition.', complexity: 'O(n) time · O(1) space', python: 'count = 0\nfor value in data:\n    if value >= threshold:\n        count = count + 1' },
  maximum: { name: 'Finding maximum', description: 'Keep the largest value seen so far while scanning the list.', complexity: 'O(n) time · O(1) space', python: 'largest = data[0]\nfor index in range(1, len(data)):\n    if data[index] > largest:\n        largest = data[index]' },
  minimum: { name: 'Finding minimum', description: 'Keep the smallest value seen so far while scanning the list.', complexity: 'O(n) time · O(1) space', python: 'smallest = data[0]\nfor index in range(1, len(data)):\n    if data[index] < smallest:\n        smallest = data[index]' },
  average: { name: 'Finding average', description: 'Add all values, then divide the total by the number of items.', complexity: 'O(n) time · O(1) space', python: 'total = 0\nfor value in data:\n    total = total + value\naverage = total / len(data)' },
  selection: { name: 'Selection sort', description: 'Find the smallest remaining value and place it in the next open position.', complexity: 'O(n²) time · O(1) space', python: 'for start in range(len(data)):\n    smallest = start\n    for index in range(start + 1, len(data)):\n        if data[index] < data[smallest]:\n            smallest = index\n    if smallest != start:\n        temp = data[start]\n        data[start] = data[smallest]\n        data[smallest] = temp' },
  insertion: { name: 'Insertion sort', description: 'Take each value and slide it left into its correct place in the sorted section.', complexity: 'O(n²) time · O(1) space', python: 'for index in range(1, len(data)):\n    position = index\n    while position > 0:\n        left = position - 1\n        if data[left] <= data[position]:\n            break\n        temp = data[left]\n        data[left] = data[position]\n        data[position] = temp\n        position = left' },
};

export function createAlgorithmFrames(input: readonly number[], algorithm: AlgorithmId, target = 50): AlgorithmFrame[] {
  if (algorithm === 'bubble' || algorithm === 'selection' || algorithm === 'insertion') {
    return createSortFrames(input, algorithm).map(frame => ({ ...frame, variables: [] }));
  }

  const values = [...input];
  const initialReadout: AlgorithmReadout = algorithm === 'total' ? { label: 'Total', value: 0 }
    : algorithm === 'average' ? { label: 'Average so far', value: null, details: [{ label: 'Total', value: 0 }, { label: 'Items', value: 0 }] }
    : algorithm === 'count' ? { label: 'Count', value: 0 }
    : algorithm === 'maximum' ? { label: 'Maximum', value: null }
    : algorithm === 'minimum' ? { label: 'Minimum', value: null }
    : { label: 'Result', value: null };
  const frames: AlgorithmFrame[] = [{ values: [...values], active: [], sorted: [], label: 'Ready to begin.', variables: [], readout: initialReadout }];
  const add = (active: number[], sorted: number[], label: string, variables: string[], codeLines: readonly number[] = [], readout?: AlgorithmReadout) => frames.push({ values: [...values], active, sorted: [...sorted], label, variables, codeLines, readout });
  const visited = new Set<number>();
  if (!values.length && (algorithm === 'average' || algorithm === 'maximum' || algorithm === 'minimum')) {
    add([], [], 'No values to process.', ['result = undefined'], [], { label: initialReadout.label, value: 'No values' });
    return frames;
  }

  if (algorithm === 'linear-search') {
    let found = -1;
    for (let index = 0; index < values.length; index++) {
      visited.add(index);
      add([index], [...visited], `Check item ${index + 1}: ${values[index]} ${values[index] === target ? 'matches' : 'does not match'} ${target}.`, [`index = ${index}`, `target = ${target}`], values[index] === target ? [2, 3, 4] : [2], { label: 'Result', value: values[index] === target ? 'Found' : null, current: values[index]!, details: [{ label: 'Checks', value: visited.size }] });
      if (values[index] === target) { found = index; break; }
    }
    add([], found < 0 ? [] : [found], found < 0 ? `${target} was not found in the list.` : `Found ${target} at position ${found + 1}.`, [`result = ${found < 0 ? 'not found' : found}`, `checks = ${visited.size}`], found < 0 ? [] : [3, 4], { label: 'Result', value: found < 0 ? 'Not found' : 'Found', details: found < 0 ? [{ label: 'Checks', value: visited.size }] : [{ label: 'Index', value: found }, { label: 'Checks', value: visited.size }] });
  } else if (algorithm === 'total' || algorithm === 'average') {
    let total = 0;
    values.forEach((value, index) => {
      total += value;
      visited.add(index);
      add([index], [...visited], `Add ${value} to the running total: ${total}.`, [`total = ${total}`, `items processed = ${index + 1}`], [2], algorithm === 'average'
        ? { label: 'Average so far', value: Number((total / (index + 1)).toFixed(2)), current: value, details: [{ label: 'Total', value: total }, { label: 'Items', value: index + 1 }] }
        : { label: 'Total', value: total, current: value });
    });
    add([], values.map((_, index) => index), algorithm === 'average' ? `Average = ${total} ÷ ${values.length} = ${(total / values.length).toFixed(2)}.` : `Final total = ${total}.`, algorithm === 'average' ? [`total = ${total}`, `average = ${(total / values.length).toFixed(2)}`] : [`total = ${total}`], algorithm === 'average' ? [3] : [2], algorithm === 'average'
      ? { label: 'Average', value: Number((total / values.length).toFixed(2)), details: [{ label: 'Total', value: total }, { label: 'Items', value: values.length }] }
      : { label: 'Total', value: total });
  } else if (algorithm === 'count') {
    let count = 0;
    const matches: number[] = [];
    values.forEach((value, index) => {
      const qualifies = value >= target;
      if (qualifies) { count++; matches.push(index); }
      add([index], matches, `${value} ${qualifies ? 'meets' : 'does not meet'} the condition (≥ ${target}).${qualifies ? ` Count is now ${count}.` : ''}`, [`count = ${count}`, `condition: value ≥ ${target}`], qualifies ? [2, 3] : [2], { label: 'Count', value: count, current: value });
    });
    add([], matches, `${count} item${count === 1 ? '' : 's'} are at least ${target}.`, [`count = ${count}`], [], { label: 'Count', value: count });
  } else {
    const findMax = algorithm === 'maximum';
    let best = values[0]!;
    let bestIndex = 0;
    add([0], [0], `Start with ${best} as the ${findMax ? 'maximum' : 'minimum'} so far.`, [`${findMax ? 'maximum' : 'minimum'} = ${best}`], [0], { label: findMax ? 'Maximum' : 'Minimum', value: best, current: best });
    for (let index = 1; index < values.length; index++) {
      const improves = findMax ? values[index]! > best : values[index]! < best;
      if (improves) { best = values[index]!; bestIndex = index; }
      visited.add(index);
      add([index], [bestIndex], `${values[index]} ${improves ? `becomes the new ${findMax ? 'maximum' : 'minimum'}` : `does not replace ${best}`}.`, [`${findMax ? 'maximum' : 'minimum'} = ${best}`, `position = ${bestIndex + 1}`], improves ? [2, 3] : [2], { label: findMax ? 'Maximum' : 'Minimum', value: best, current: values[index]! });
    }
    add([], [bestIndex], `The ${findMax ? 'maximum' : 'minimum'} is ${best}, at position ${bestIndex + 1}.`, [`${findMax ? 'maximum' : 'minimum'} = ${best}`], [], { label: findMax ? 'Maximum' : 'Minimum', value: best });
  }
  return frames;
}

type SortFrame = Omit<AlgorithmFrame, 'variables'>;

export function createSortFrames(input: readonly number[], algorithm: SortAlgorithm, onFrame?: (frame: SortFrame) => void): SortFrame[] {
  const values = [...input];
  const ids = values.map((_, index) => index);
  const frames: SortFrame[] = [];
  const add = (active: number[], sorted: number[], label: string, operation?: AlgorithmFrame['operation'], codeLines: readonly number[] = []) => {
    const frame: SortFrame = { values: [...values], ids: [...ids], active, sorted: [...sorted], label, operation, codeLines };
    if (onFrame) onFrame(frame);
    else frames.push(frame);
  };
  add([], [], 'Ready to sort.');
  const swap = (left: number, right: number) => {
    [values[left], values[right]] = [values[right]!, values[left]!];
    [ids[left], ids[right]] = [ids[right]!, ids[left]!];
  };
  const sorted = new Set<number>();

  if (algorithm === 'bubble') {
    for (let end = values.length - 1; end > 0; end--) {
      let swapped = false;
      for (let index = 0; index < end; index++) {
        add([index, index + 1], [...sorted], `Compare ${values[index]} and ${values[index + 1]}.`, 'compare', [3]);
        if (values[index]! > values[index + 1]!) {
          swap(index, index + 1);
          swapped = true;
          add([index, index + 1], [...sorted], `Swap them: ${values[index]} moves left.`, 'move', [4, 5, 6, 7]);
        }
      }
      sorted.add(end);
      if (!swapped) break;
    }
  } else if (algorithm === 'selection') {
    for (let start = 0; start < values.length; start++) {
      let min = start;
      for (let index = start + 1; index < values.length; index++) {
        add([min, index], [...sorted], `Compare ${values[min]} with ${values[index]}; keep the smaller value.`, 'compare', values[index]! < values[min]! ? [3, 4] : [3]);
        if (values[index]! < values[min]!) min = index;
      }
      if (min !== start) {
        swap(start, min);
        add([start, min], [...sorted], `Place ${values[start]} in position ${start + 1}.`, 'move', [5, 6, 7, 8]);
      }
      sorted.add(start);
    }
  } else {
    sorted.add(0);
    for (let index = 1; index < values.length; index++) {
      let cursor = index;
      while (cursor > 0) {
        add([cursor - 1, cursor], [...sorted], `Compare ${values[cursor - 1]} and ${values[cursor]}.`, 'compare', values[cursor - 1]! <= values[cursor]! ? [4, 5] : [4]);
        if (values[cursor - 1]! <= values[cursor]!) break;
        const value = values[cursor]!;
        swap(cursor - 1, cursor);
        cursor--;
        add([cursor, cursor + 1], [...sorted], `Move ${value} one place to the left.`, 'move', [6, 7, 8, 9]);
      }
      sorted.add(index);
      add([cursor], [...sorted], `Insert ${values[cursor]} into the sorted section.`);
    }
  }

  add([], values.map((_, index) => index), 'Array sorted.', 'complete');
  return frames;
}

export function createRandomValues(size = 18): number[] {
  return Array.from({ length: size }, () => Math.floor(Math.random() * 90) + 10);
}

/** Compact immutable playback snapshots for large arrays. Each identity and value
 * occupies two bytes instead of a boxed array slot; the public teaching trace stays unchanged. */
export type VisualizationFrame = Omit<AlgorithmFrame, 'values' | 'ids' | 'active' | 'sorted'> & {
  values: number[] | Uint16Array;
  ids?: number[] | Uint16Array;
  active: number[] | Uint16Array;
  sorted: number[] | Uint16Array;
};

export function createVisualizationFrames(input: readonly number[], algorithm: AlgorithmId, target = 50): VisualizationFrame[] {
  if (algorithm !== 'bubble' && algorithm !== 'selection' && algorithm !== 'insertion') return createAlgorithmFrames(input, algorithm, target);
  // The visualizer accepts integer values 10–99 and at most 256 identities.
  // Fall back to the unrestricted public trace for other callers.
  if (input.length > 65536 || input.some(value => !Number.isInteger(value) || value < 0 || value > 65535)) return createAlgorithmFrames(input, algorithm, target);
  const frames: VisualizationFrame[] = [];
  createSortFrames(input, algorithm, frame => {
    frames.push({ ...frame, values: Uint16Array.from(frame.values), ids: Uint16Array.from(frame.ids ?? []), active: Uint16Array.from(frame.active), sorted: Uint16Array.from(frame.sorted), variables: [] });
  });
  return frames;
}

export const ARRAY_SIZES = [8, 18, 32, 48, 64, 96, 128, 256] as const;

/** Automatic playback, scaled to the amount of work and the number of bars.
 * Large arrays batch intermediate frames; manual stepping always advances one.
 */
export function playbackForSize(size: number, frameCount: number) {
  const preset = size >= 256 ? { interval: 16, batch: 256, motion: 48 }
    : size >= 128 ? { interval: 16, batch: 80, motion: 48 }
    : size >= 96 ? { interval: 24, batch: 16, motion: 60 }
    : size >= 64 ? { interval: 32, batch: 8, motion: 64 }
    : size >= 48 ? { interval: 45, batch: 4, motion: 75 }
    : size >= 32 ? { interval: 90, batch: 2, motion: 100 }
    : size >= 18 ? { interval: 150, batch: 1, motion: 120 }
    : { interval: 280, batch: 1, motion: 220 };

  // Preserve at least 90 visual updates on long traces, and every frame on short
  // traces such as searches that finish after just a handful of comparisons.
  return { ...preset, batch: Math.max(1, Math.min(preset.batch, Math.floor(frameCount / 90))) };
}
