import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCompiled } from './runner';
import { COMPILED_LANGUAGES } from './config';
describe('compiled workspace execution client',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it.each(['java','visual-basic'] as const)('sends %s to the same-origin compiler endpoint only on run',async language=>{
    const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({version:'1.2.3',run:{code:0,signal:null,output:'42\n'}})));
    vi.stubGlobal('fetch',fetchMock);
    const result=await runCompiled(language,COMPILED_LANGUAGES[language].example,'',new AbortController().signal);
    expect(result.run?.output).toBe('42\n');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/compile');
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({language,source:COMPILED_LANGUAGES[language].example,stdin:''});
  });
  it('reports a missing backend instead of fabricating output',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({error:'Compiler server is not configured.'}),{status:503})));
    await expect(runCompiled('java','class Main {}','',new AbortController().signal)).rejects.toThrow('Compiler server is not configured.');
  });
});
