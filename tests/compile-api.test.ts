import {describe, expect, it} from 'vitest';
import {validateCompilation, onRequestPost} from '../functions/api/compile';
import type {Context} from '../functions/_lib/core';

describe('compiler API boundaries',()=>{
  it('allows only Java and VB.NET with bounded source and input',()=>{
    expect(validateCompilation({language:'java',source:'class Main {}',stdin:''})).toEqual({language:'java',source:'class Main {}',stdin:''});
    expect(validateCompilation({language:'visual-basic',source:'Module Program',stdin:'abc'})).not.toBeNull();
    for(const data of [null,{language:'python',source:'print(1)',stdin:''},{language:'java',source:' ',stdin:''},{language:'java',source:'x'.repeat(32001),stdin:''},{language:'java',source:'x',stdin:'x'.repeat(8001)}]) expect(validateCompilation(data)).toBeNull();
  });
  it('fails closed if no compiler is configured',async()=>{
    const ctx={request:new Request('https://pico.example/api/compile',{method:'POST',headers:{Origin:'https://pico.example','Content-Type':'application/json'},body:'{}'}),env:{}} as Context;
    const response=await onRequestPost(ctx);
    expect(response.status).toBe(503);
  });
  it('rejects requests from other origins',async()=>{
    const ctx={request:new Request('https://pico.example/api/compile',{method:'POST',headers:{Origin:'https://elsewhere.example'},body:'{}'}),env:{}} as Context;
    expect((await onRequestPost(ctx)).status).toBe(403);
  });
});
