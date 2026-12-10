import {reducedMotion} from './motion';

const moving=new WeakMap();
// Measure only neighbouring sections, never every row in a large table.
export function disclosureNeighbours(node){
  const nodes=new Set();
  for(let current=node;current?.parentElement;current=current.parentElement){
    for(const sibling of current.parentElement.children)if(sibling!==current&&sibling.getClientRects().length)nodes.add(sibling);
    if(current.parentElement.matches('main,.modal-body,.modal-content,dialog'))break;
  }
  return new Map([...nodes].map(element=>[element,element.getBoundingClientRect()]));
}
export function settleDisclosure(before){
  const changes=[...before].filter(([node])=>node.isConnected).map(([node,rect])=>({node,rect,next:node.getBoundingClientRect()}));
  const animations=[];
  for(const {node,rect,next} of changes){
    moving.get(node)?.cancel();
    if(reducedMotion()||!node.animate||!next.height)continue;
    const x=rect.left-next.left,y=rect.top-next.top;
    if(Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(rect.width-next.width)<1)continue;
    const animation=node.animate([{transform:`translate(${x}px,${y}px)`,opacity:Math.abs(rect.width-next.width)>1?.7:1},{transform:'none',opacity:1}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});
    moving.set(node,animation);animations.push(animation);
  }
  return ()=>animations.forEach(animation=>animation.cancel());
}
