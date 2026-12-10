import {useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,X,Search} from 'lucide-react';

export default function FilterChoices({label,options,value,onChange,search:remoteSearch,onSearch,loading=false,error=''}){
 const [search,setSearch]=useState(''),[expanded,setExpanded]=useState(false),[open,setOpen]=useState(false);
 const trigger=useRef(null),dialog=useRef(null),title=useId();
 const selected=options.filter(o=>value.includes(o.value)),query=remoteSearch??search;
 const shown=onSearch?options:options.filter(o=>o.label.toLowerCase().includes(query.toLowerCase()));
 const close=()=>setOpen(false);
 useEffect(()=>{
  if(!open)return;
  const node=dialog.current;
  const position=()=>{
   const viewport=window.visualViewport,width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
   const offsetTop=viewport?.offsetTop||0,offsetLeft=viewport?.offsetLeft||0;
   const mobile=width<=600,box=trigger.current.getBoundingClientRect();
   const w=mobile?width-24:Math.min(Math.max(box.width,320),480,width-32),h=Math.min(mobile?440:Math.max(260,Math.min(440,210+options.length*44)),height-32);
   const top=mobile?offsetTop+height-h-12:Math.max(offsetTop+16,Math.min(box.bottom+6,offsetTop+height-h-16));
   Object.assign(node.style,{width:w+'px',height:h+'px',left:(mobile?offsetLeft+12:Math.max(offsetLeft+16,Math.min(box.left,offsetLeft+width-w-16)))+'px',top:top+'px'});
  };
  node.showModal();position();node.querySelector('input[type=search]')?.focus({preventScroll:true});
  window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
  return()=>{window.removeEventListener('resize',position);window.visualViewport?.removeEventListener('resize',position);node.close();trigger.current?.focus({preventScroll:true});};
 },[open]);
 function trap(event){
  event.stopPropagation();
  if(event.key!=='Tab')return;
  const controls=[...dialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 }
 return <div className="filter-field">
  <button ref={trigger} type="button" className="filter-trigger" aria-haspopup="dialog" aria-expanded={open} aria-label={label+': '+(value.length?value.length+' selected':'All')} onClick={()=>setOpen(true)}><span><strong>{label}</strong><span className="filter-value">{value.length?value.length+' selected':'All'}</span></span><ChevronDown size={16}/></button>
  {!!selected.length&&<div className="filter-selections" aria-label={'Selected '+label.toLowerCase()}>{(expanded?selected:selected.slice(0,2)).map(o=><span className="filter-chip" key={o.value}><span>{o.label}</span><button type="button" className="icon-button" aria-label={'Remove '+o.label+' from '+label} onClick={()=>onChange(value.filter(v=>v!==o.value))}><X size={14}/></button></span>)}{selected.length>2&&<button type="button" className="filter-more" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer':'Show '+(selected.length-2)+' more'}</button>}</div>}
  <dialog ref={dialog} className="filter-selection-dialog" aria-labelledby={title} onKeyDown={trap} onCancel={e=>{e.preventDefault();e.stopPropagation();close();}} onClick={e=>{if(e.target===dialog.current){const r=dialog.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}}>
   <header><h3 id={title}>{label}</h3><button type="button" className="icon-button" aria-label={'Close '+label+' selection'} onClick={close}><X size={18}/></button></header>
   <label className="filter-search"><span>Search {label.toLowerCase()}</span><span><Search size={16}/><input type="search" value={query} onChange={e=>onSearch?onSearch(e.target.value):setSearch(e.target.value)}/></span></label>
   <div className="filter-options" role="group" aria-label={label} aria-busy={loading}>{shown.map(o=><label key={o.value}><input type="checkbox" checked={value.includes(o.value)} onChange={e=>onChange(e.target.checked?[...value,o.value]:value.filter(v=>v!==o.value))}/><span>{o.label}</span></label>)}{loading&&<p role="status">Searching...</p>}{error&&<p role="alert">{error}</p>}{!shown.length&&!loading&&!error&&<p>{onSearch&&query.trim().length<2?'Enter at least two characters.':'No matches'}</p>}</div>
   <div className="filter-panel-actions"><button type="button" className="button" disabled={!value.length} onClick={()=>onChange([])}>Clear selection</button><span role="status">{value.length?value.length+' selected':'All'}</span><button type="button" className="button primary" onClick={close}>Done</button></div>
  </dialog>
 </div>;
}
