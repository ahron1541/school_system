import {useEffect,useRef} from 'react';
import {disclosureNeighbours,settleDisclosure} from '../lib/disclosureMotion';
import {reducedMotion} from '../lib/motion';

// Native details semantics and mounted children are preserved, including drafts.
export default function AnimatedDetails({children,onClick,...props}){
  const ref=useRef(null),cleanup=useRef(()=>{});
  useEffect(()=>()=>cleanup.current(),[]);
  return <details {...props} ref={ref} onClick={event=>{
    onClick?.(event);
    const summary=event.target.closest('summary');
    if(event.defaultPrevented||!summary||summary.parentElement!==ref.current||event.target.closest('a,button,input,select,textarea'))return;
    event.preventDefault();
    const node=ref.current;
    const before=disclosureNeighbours(node);
    cleanup.current();
    node.open=!node.open;
    const stop=settleDisclosure(before);
    const animations=[];
    if(node.open&&!reducedMotion())for(const child of node.children){
      if(child!==summary&&child.animate)animations.push(child.animate([{opacity:0,transform:'translateY(-4px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'}));
    }
    cleanup.current=()=>{stop();animations.forEach(animation=>animation.cancel());};
  }}>{children}</details>;
}
