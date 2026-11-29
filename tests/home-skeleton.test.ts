import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { HomeLoading } from '../src/app/components/WorkspaceLoading';

const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

describe('Pico workspace-selector home skeleton',()=>{
  it('uses the same two-column desktop grid and single-column mobile layout for data cards',()=>{
    const home=read('src/styles/home.css');
    const loading=read('src/app/components/workspace-loading.css');
    const boot=read('index.html');
    expect(home).toMatch(/\.home-group-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    expect(home).not.toMatch(/\.home-group--data\s+\.home-group-grid/);
    expect(loading).not.toMatch(/\.pico-load-home-section--data\s+\.pico-load-home-grid/);
    expect(boot).not.toMatch(/\.pico-initial-home-data\s+\.pico-initial-home-cards/);
    expect(loading).toContain('.pico-load-home-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))');
    expect(boot).toContain('.pico-initial-home-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))');
  });
  it('keeps three visual cards per desktop row in every loading stage',()=>{
    const home=read('src/styles/home.css');
    const loading=read('src/app/components/workspace-loading.css');
    const boot=read('index.html');
    expect(home).toMatch(/\.home-group--visual \.home-group-grid\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    expect(loading).toContain('.pico-load-home-section--visual .pico-load-home-grid{grid-template-columns:repeat(3,minmax(0,1fr))');
    expect(boot).toContain('.pico-initial-home-visual .pico-initial-home-cards{grid-template-columns:repeat(3,minmax(0,1fr))');
    for(const css of [home,loading,boot]){
      expect(css).toMatch(/max-width:\s*760px/);
      expect(css).toMatch(/max-width:\s*640px/);
    }
    const markup=renderToStaticMarkup(createElement(HomeLoading));
    expect(markup).toContain('pico-load-home-learning');
    expect(markup).toContain('pico-load-home-tech');
    expect(boot).toContain('pico-initial-home-learning');
    expect(boot).toContain('pico-initial-home-tech');
  });
  it('matches the side carousel layout on both loading screens',()=>{
    const markup=renderToStaticMarkup(createElement(HomeLoading));
    const react=new JSDOM(markup).window.document;
    const html=new JSDOM(read('index.html')).window.document;
    for(const [doc,prefix] of [[react,'pico-load-home'],[html,'pico-initial-home']] as const){
      const layout=doc.querySelector('.'+prefix+'-workspaces')!;
      expect(layout.children).toHaveLength(3);
      expect(layout.firstElementChild?.classList.contains(prefix+'-tech-rail--left')).toBe(true);
      expect(layout.lastElementChild?.classList.contains(prefix+'-tech-rail--right')).toBe(true);
      expect(layout.querySelectorAll('.'+prefix+'-tech-logo')).toHaveLength(11);
      expect(doc.querySelector('.'+prefix+'-hero .'+prefix+'-tech')).not.toBeNull();
    }
  });
  it('matches the Code, Visual Labs and Data Lab card counts',()=>{
    const html=renderToStaticMarkup(createElement(HomeLoading));
    expect(html).toContain('data-loading-workspace="Home"');
    expect(html).toContain('aria-label="Opening Pico home"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-hidden="true"');
    expect((html.match(/class="pico-load-home-card"/g)??[])).toHaveLength(9);
    expect((html.match(/class="pico-load-home-section /g)??[])).toHaveLength(3);
    expect(html).toContain('pico-load-home-section--code');
    expect(html).toContain('pico-load-home-section--visual');
    expect(html).toContain('pico-load-home-section--data');
    const document = new JSDOM(html).window.document;
    for (const [kind, count] of [['code', 2], ['visual', 5], ['data', 2]] as const) {
      expect(document.querySelectorAll('.pico-load-home-section--' + kind + ' .pico-load-home-card')).toHaveLength(count);
    }
    expect(html).not.toContain('pico-load-home-section--games');
    expect(html).not.toMatch(/<button\b|<a\b|<input\b/);
  });

  it('uses a real lazy import fallback on /app without delaying the loaded UI',()=>{
    const entry=read('src/main.tsx');
    expect(entry).toContain("const initialHomeScreen = inApp &&");
    expect(entry).toContain('!workspaceFromLocation(window.location.pathname, window.location.search)');
    expect(entry).toContain('initialHomeScreen ? <HomeLoading /> : null');
    expect(entry).toContain('<AppBootReady /></Suspense>');
    expect(entry).toContain("document.querySelector('.pico-initial-home-loading')?.remove();");
    expect(entry).toContain('useLayoutEffect(() => {');
    expect(read('src/app/components/workspace-loading.css')).toContain('prefers-reduced-motion:reduce');
  });

  it('renders a matching initial HTML shell only for the /app home route',()=>{
    const initialHtml=read('index.html');
    const cases=[
      {path:'/app',show:true},
      {path:'/app/',show:true},
      {path:'/',show:false},
      {path:'/app?tool=flowchart',show:false},
      {path:'/app?tool=algorithm',show:false},
      {path:'/app/algorithm',show:false},
      {path:'/app?tool=binary',show:false},
      {path:'/app?tool=sql',show:false},
      {path:'/app/sql',show:false},
      {path:'/app?tool=pseudocode',show:false},
      {path:'/app/pseudocode',show:false},
      {path:'/app/flowchart',show:false},
      {path:'/app#privacy',show:false},
    ];
    for(const {path,show} of cases){
      const document=new JSDOM(initialHtml,{url:'https://picompiler.pages.dev'+path,runScripts:'dangerously'}).window.document;
      expect(document.documentElement.classList.contains('pico-initial-home-route')).toBe(show);
      const home=document.querySelector('.pico-initial-home-loading');
      expect(home).not.toBeNull();
      expect(home?.parentElement?.tagName).toBe('BODY');
      expect(home?.previousElementSibling?.id).toBe('root');
      expect(document.defaultView!.getComputedStyle(home!).position).toBe('fixed');
      expect(document.defaultView!.getComputedStyle(home!).display==='block').toBe(show);
      const landing=document.querySelector('.pico-loading')!;
      expect(document.defaultView!.getComputedStyle(landing).display==='none').toBe(path!=='/');
    }
    const home=new JSDOM(initialHtml).window.document.querySelector('.pico-initial-home-loading');
    expect(home?.querySelectorAll('.pico-initial-home-card')).toHaveLength(9);
    expect(home?.querySelectorAll('.pico-initial-home-group')).toHaveLength(3);
    expect(home?.querySelectorAll('.pico-initial-home-data .pico-initial-home-card')).toHaveLength(2);
    expect(home?.querySelectorAll('.pico-initial-home-visual .pico-initial-home-card')).toHaveLength(5);
  });
});
