import {useLayoutEffect,useRef} from 'react';
import {reducedMotion} from '../lib/motion';

// Fade only a newly fulfilled user query, never unchanged polling results.
export function useResultFade(query,ready){
  const ref=useRef(null),lastQuery=useRef(null);
  useLayoutEffect(()=>{
    if(!ready)return;
    const previous=lastQuery.current;
    lastQuery.current=query;
    const body=ref.current?.querySelector('tbody');
    if(previous===null||previous===query||!body?.animate||reducedMotion())return;
    const animation=body.animate([{opacity:.55},{opacity:1}],{duration:180,easing:'ease-out'});
    return()=>animation.cancel();
  },[query,ready]);
  return ref;
}
