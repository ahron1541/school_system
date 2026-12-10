import {useLayoutEffect,useRef,useState} from 'react';
import {reducedMotion} from '../lib/motion';
import {disclosureNeighbours,settleDisclosure} from '../lib/disclosureMotion';

// Keep the exit visual mounted, but remove its controls from keyboard navigation.
export function useDisclosureMotion(open,{side=false}={}){
  const ref=useRef(null),[present,setPresent]=useState(open);
  const positions=useRef(new Map());
  const previousOpen=useRef(open);
  const visible=open||present;
  useLayoutEffect(()=>{
    const previous=positions.current;
    positions.current=disclosureNeighbours(ref.current);
    const cancel=settleDisclosure(previous);
    return cancel;
  },[visible]);
  useLayoutEffect(()=>{
    let frame;
    const measure=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=null;positions.current=disclosureNeighbours(ref.current);});};
    window.addEventListener('scroll',measure,true);
    window.addEventListener('resize',measure);
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',measure,true);window.removeEventListener('resize',measure);};
  },[]);
  useLayoutEffect(()=>{
    const node=ref.current;
    if(!node)return;
    node.inert=!open;
    // Initial render (including Strict Mode replay) must not hide visible controls.
    if(previousOpen.current===open)return;
    previousOpen.current=open;
    if(open)setPresent(true);
    if(reducedMotion()||!node.animate){setPresent(open);return;}
    if(!open&&!present)return;
    const offset=side?'translateX(8px)':'translateY(-6px)';
    const frames=[{opacity:0,transform:offset},{opacity:1,transform:'none'}];
    const animation=node.animate(open?frames:[...frames].reverse(),{duration:open?200:150,easing:open?'ease-out':'ease-in'});
    animation.onfinish=()=>{if(!open)setPresent(false);};
    return()=>{animation.onfinish=null;animation.cancel();};
  },[open,side]);
  return {ref,visible:open||present};
}
