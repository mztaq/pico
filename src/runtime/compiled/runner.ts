import { type CompiledLanguage, type CompilerResult } from './config';
export async function runCompiled(language: CompiledLanguage, source: string, stdin: string, signal: AbortSignal): Promise<CompilerResult> {
  const response = await fetch('/api/compile', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language, source, stdin }), signal, cache: 'no-store',
  });
  let result: unknown;
  try { result = await response.json(); } catch { throw new Error('Compiler service unavailable.'); }
  if (!response.ok) {
    const error = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Compiler service unavailable.';
    throw new Error(error);
  }
  if (!result || typeof result !== 'object' || !('version' in result) || typeof result.version !== 'string' || (!('compile' in result) && !('run' in result))) throw new Error('Invalid compiler response.');
  return result as CompilerResult;
}
