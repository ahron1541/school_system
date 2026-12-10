import {flushSync} from 'react-dom';

let active=null,sequence=0,fallback=null;
const owners=new WeakMap();
export const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Animate snapshots, never a second mounted copy of a live form or scanner page.
export function transition(update,{target,kind='module',enabled=true,after}={}){
  const ticket=++sequence;
  fallback?.cancel();fallback=null;
  active?.skipTransition();active=null;
  let applied=false;
  const name=kind==='portrait'?'student-portrait':'workspace-content';
  let destination;
  const commit=()=>{
    if(applied||ticket!==sequence)return;
    applied=true;
    if(target&&owners.get(target)===ticket)target.style.viewTransitionName='';
    flushSync(update);
    destination=after?after():target;
    if(destination){owners.set(destination,ticket);destination.style.viewTransitionName=name;}
  };
  const clean=()=>{
    for(const element of [target,destination])if(element&&owners.get(element)===ticket){element.style.viewTransitionName='';owners.delete(element);}
    if(ticket===sequence){delete document.documentElement.dataset.motion;active=null;}
  };
  const canAnimate=enabled&&!reducedMotion()&&target?.isConnected&&!document.querySelector('[data-tutorial-panel]');
  if(!canAnimate||typeof document.startViewTransition!=='function'){
    if(canAnimate&&kind!=='portrait'&&target.animate){
      // Update immediately: visual feedback must never gate navigation or input.
      commit();clean();
      fallback=destination?.animate?.([{opacity:.65},{opacity:1}],{duration:180,easing:'ease-out'});
    }else{commit();clean();}
    return;
  }
  document.documentElement.dataset.motion=kind;
  owners.set(target,ticket);target.style.viewTransitionName=name;
  try{
    const view=document.startViewTransition(commit);active=view;
    view.ready.catch(()=>{});
    view.finished.catch(()=>{}).finally(clean);
  }catch{commit();clean();}
}
