// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { ALGORITHM_PREFERENCES_KEY, loadAlgorithmPreferences, normalizeAlgorithmPreferences, saveAlgorithmPreferences } from './preferences';

describe('algorithm workspace preferences', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());
  it('defaults to bubble sort and 18 bars for new users', () => {
    expect(loadAlgorithmPreferences()).toEqual({ algorithm: 'bubble', size: 18 });
  });
  it('restores both choices and saves only the two preference fields', () => {
    saveAlgorithmPreferences({ algorithm: 'maximum', size: 256 });
    expect(loadAlgorithmPreferences()).toEqual({ algorithm: 'maximum', size: 256 });
    expect(JSON.parse(localStorage.getItem(ALGORITHM_PREFERENCES_KEY)!)).toEqual({ algorithm: 'maximum', size: 256 });
  });
  it('validates each field independently and rejects inherited names', () => {
    expect(normalizeAlgorithmPreferences({ algorithm: 'selection', size: 192 })).toEqual({ algorithm: 'selection', size: 18 });
    expect(normalizeAlgorithmPreferences({ algorithm: 'constructor', size: 64 })).toEqual({ algorithm: 'bubble', size: 64 });
    expect(normalizeAlgorithmPreferences({ algorithm: 'missing', size: '256' })).toEqual({ algorithm: 'bubble', size: 18 });
    localStorage.setItem(ALGORITHM_PREFERENCES_KEY, '{invalid');
    expect(loadAlgorithmPreferences()).toEqual({ algorithm: 'bubble', size: 18 });
  });
  it('works when browser storage is disabled', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(loadAlgorithmPreferences()).toEqual({ algorithm: 'bubble', size: 18 });
    expect(() => saveAlgorithmPreferences({ algorithm: 'count', size: 8 })).not.toThrow();
  });
});
