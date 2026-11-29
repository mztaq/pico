import { ALGORITHM_INFO, ARRAY_SIZES, type AlgorithmId } from './sorting';

export const ALGORITHM_PREFERENCES_KEY = 'pico.algorithm.preferences.v1';
export interface AlgorithmPreferences {
  algorithm: AlgorithmId;
  size: number;
}
const defaults: AlgorithmPreferences = { algorithm: 'bubble', size: 18 };

export function normalizeAlgorithmPreferences(raw: unknown): AlgorithmPreferences {
  if (!raw || typeof raw !== 'object') return { ...defaults };
  const value = raw as Partial<AlgorithmPreferences>;
  return {
    algorithm: typeof value.algorithm === 'string' && Object.prototype.hasOwnProperty.call(ALGORITHM_INFO, value.algorithm) ? value.algorithm : defaults.algorithm,
    size: typeof value.size === 'number' && ARRAY_SIZES.some(size => size === value.size) ? value.size : defaults.size,
  };
}

export function loadAlgorithmPreferences(): AlgorithmPreferences {
  try {
    return normalizeAlgorithmPreferences(JSON.parse(window.localStorage.getItem(ALGORITHM_PREFERENCES_KEY) ?? 'null'));
  } catch {
    return { ...defaults };
  }
}

export function saveAlgorithmPreferences(preferences: AlgorithmPreferences): void {
  try {
    window.localStorage.setItem(ALGORITHM_PREFERENCES_KEY, JSON.stringify(normalizeAlgorithmPreferences(preferences)));
  } catch {
    // Storage may be unavailable; the current workspace remains usable.
  }
}
