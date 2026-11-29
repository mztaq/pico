import { checkOrigin, fail, json, readJsonBody, type Context } from '../_lib/core';
import { rateLimit } from '../_lib/rate-limit';
import { COMPILED_LANGUAGES, isCompiledLanguage, MAX_COMPILED_SOURCE, MAX_COMPILED_INPUT, type CompilerStage } from '../../src/runtime/compiled/config';
export function validateCompilation(data: Record<string, unknown> | null) {
  if (!data || !isCompiledLanguage(data.language) || typeof data.source !== 'string' || !data.source.trim() ||
      data.source.length > MAX_COMPILED_SOURCE || typeof data.stdin !== 'string' || data.stdin.length > MAX_COMPILED_INPUT) return null;
  return { language: data.language, source: data.source, stdin: data.stdin };
}
function parseStage(value: unknown): CompilerStage | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const stage = value as Record<string, unknown>;
  if (typeof stage.output !== 'string' || (stage.code !== null && !Number.isInteger(stage.code))) return undefined;
  return { output: stage.output.slice(0, 16000), code: typeof stage.code === 'number' ? stage.code : null, signal: typeof stage.signal === 'string' ? stage.signal.slice(0,80) : null };
}
export const onRequestPost = async (ctx: Context): Promise<Response> => {
  const origin = checkOrigin(ctx.request);
  if (origin) return origin;
  const { PISTON_EXECUTE_URL, PISTON_API_TOKEN, PISTON_JAVA_VERSION, PISTON_VB_VERSION } = ctx.env;
  if (!PISTON_EXECUTE_URL || !PISTON_API_TOKEN || !ctx.env.DB) return fail(503, 'Compiler server is not configured.');
  let endpoint: URL;
  try {
    endpoint = new URL(PISTON_EXECUTE_URL);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || !endpoint.pathname.endsWith('/api/v2/execute')) throw new Error();
  } catch { return fail(503, 'Compiler server is not configured.'); }
  const { data, tooLarge } = await readJsonBody(ctx.request, 256 * 1024);
  if (tooLarge) return fail(413, 'Source or input is too large.');
  const input = validateCompilation(data);
  if (!input) return fail(400, 'Invalid source or input.');
  const version = input.language === 'java' ? PISTON_JAVA_VERSION : PISTON_VB_VERSION;
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return fail(503, 'This compiler runtime is not configured.');
  try {
    const limited = await rateLimit(ctx, 'compile', 8);
    if (limited) return limited;
  } catch { return fail(503, 'Compiler service temporarily unavailable.'); }
  const info = COMPILED_LANGUAGES[input.language];
  try {
    const upstream = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + PISTON_API_TOKEN },
      body: JSON.stringify({
        language: info.runtime, version, files: [{ name: info.filename, content: input.source }],
        stdin: input.stdin, args: [], compile_timeout: 10000, run_timeout: 3000,
        compile_memory_limit: 512 * 1024 * 1024, run_memory_limit: 512 * 1024 * 1024,
      }),
    });
    if (!upstream.ok) return fail(502, 'Compiler runtime unavailable.');
    const reader = upstream.body?.getReader();
    if (!reader) return fail(502, 'Invalid compiler response.');
    let total = 0; const decoder = new TextDecoder(); let text = '';
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 128 * 1024) { void reader.cancel().catch(() => {}); return fail(502, 'Compiler output limit exceeded.'); }
        text += decoder.decode(value, {stream:true});
      }
      text += decoder.decode();
    } finally { reader.releaseLock(); }
    const result = JSON.parse(text) as Record<string,unknown>;
    const compile = parseStage(result.compile); const run = parseStage(result.run);
    if (!compile && !run) return fail(502, 'Invalid compiler response.');
    return json({ version, compile, run });
  } catch { return fail(502, 'Compiler server unavailable or timed out.'); }
};
