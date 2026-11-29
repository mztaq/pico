import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
describe('Interactive workspace fluid background',()=>{
  it('mounts the same theme-aware fluid in all eight workspaces, excluding the embedded CPU preview',()=>{
    for(const path of ['src/app/App.tsx','src/flowchart/FlowchartWorkspace.tsx','src/logic/LogicWorkspace.tsx','src/cpu/CpuStudio.tsx','src/binary/BinaryLab.tsx','src/sql/SqlPlayground.tsx','src/traffic/TrafficStorm.tsx']){
      expect(read(path)).toContain('<WorkspaceFluidBackground theme={theme}/>');
      expect(read(path)).toContain('workspace-fluid-surface');
    }
    expect(read('src/cpu/CpuStudio.tsx')).toContain('{!landingPreview && <WorkspaceFluidBackground theme={theme}/>}');
    expect(read('src/app/components/WorkspaceFluidBackground.tsx')).toContain('workspace disabled={theme.highContrast}');
  });
  it('schedules algorithm playback on animation frames with a 60 Hz target',()=>{
    const visualizer=read('src/visualizer/AlgorithmVisualizer.tsx');
    expect(visualizer).toContain('const displayInterval = 1000 / 60;');
    expect(visualizer).toContain('window.requestAnimationFrame(tick)');
    expect(visualizer).toContain('window.cancelAnimationFrame(animation)');
    expect(visualizer).not.toContain('aria-label="Animation speed"');
  });
  it('keeps pointer interaction, limits workspace GPU cost and blurs only the decorative canvas',()=>{
    const engine=read('src/app/components/home-fluid-engine.js');
    const css=read('src/app/components/workspace-fluid.css');
    expect(engine).toContain('const frameInterval = 1000 / 30;');
    expect(engine).toContain('SIM_RESOLUTION: workspace ? 64 : 128');
    expect(engine).toContain("parent.addEventListener('pointermove', onPointer, {passive: true, capture: true});");
    expect(engine).toContain("parent.addEventListener('pointerdown', onPointer, {passive: true, capture: true});");
    expect(css).toContain('pointer-events: none');
    expect(css).toContain('.pico-workspace-fluid canvas {');
    expect(css).toContain('filter: blur(12px) saturate(.9)');
    expect(css).toContain('opacity: .32');
    expect(css).toContain('var(--ds-panel) 68%, transparent');
    expect(css).toContain('var(--editor-bg, var(--bg)) 72%, transparent');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(read('src/app/styles/ios-workspace.css')).toMatch(/\.run-button\s*\{\s*border-radius: var\(--ds-radius-md\)/);
  });
});
