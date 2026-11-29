import {useEffect,useState,type ReactNode} from 'react';
import {ArrowLeft} from 'lucide-react';
import {cssVariables,getTheme,contrastRatio} from '../app/themes';
import {loadSettings} from '../storage/settings';
import {WorkspaceFluidBackground} from '../app/components/WorkspaceFluidBackground';
import './labs.css';
export function LabShell({title,onHome,toolbar,children,inspector}:{title:string;onHome:()=>void;toolbar:ReactNode;children:ReactNode;inspector:ReactNode}){
 const [theme,setTheme]=useState(()=>getTheme(loadSettings().theme));
 useEffect(()=>{const sync=()=>setTheme(getTheme(loadSettings().theme));window.addEventListener('pico:settings-saved',sync);window.addEventListener('storage',sync);return()=>{window.removeEventListener('pico:settings-saved',sync);window.removeEventListener('storage',sync)}},[]);
 return <div className="pico-app cs-lab workspace-fluid-surface" data-pico-theme={theme.id} style={{...cssVariables(theme),'--on-accent':contrastRatio('#fff',theme.accent)>=contrastRatio('#000',theme.accent)?'#fff':'#000'} as React.CSSProperties}>
 <WorkspaceFluidBackground theme={theme}/>
 <header className="topbar pico-appbar"><div className="pico-appbar-lead"><button className="toolbar-button home-button" aria-label="Go to home screen" onClick={onHome}><ArrowLeft size={16}/></button><button className="brand-lockup pico-brand-home" aria-label="Pico, back to Workspaces" onClick={onHome}><img className="brand-mark" src="/pico-logo.svg" alt="" width="26" height="26"/><span>Pico<span className="brand-period">.</span></span></button></div><div className="topbar-spacer"/></header>
 <main className="cs-lab-main" aria-label={title}><div className="cs-lab-toolbar">{toolbar}</div><div className="cs-lab-layout"><section className="cs-lab-board">{children}</section><aside className="cs-lab-inspector">{inspector}</aside></div></main></div>
}
