import {useId,useRef,useState,useLayoutEffect,useEffect} from 'react';
import {ChevronLeft,ChevronRight,Search,X,SlidersHorizontal,ArrowUp,ArrowDown,ArrowUpDown} from 'lucide-react';
import {createPortal} from 'react-dom';
import {useDisclosureMotion} from '../hooks/useDisclosureMotion';
import './table-controls.css';

// Draft filters are local until Apply; cancel never changes the queried dataset.
export function SlidingTabs({value,children,...props}){
  const root=useRef(null);
  useLayoutEffect(()=>{
    const node=root.current;
    const measure=()=>{
      const selected=node.querySelector('[aria-pressed="true"]');
      if(!selected)return;
      node.style.setProperty('--tab-x',selected.offsetLeft+'px');
      node.style.setProperty('--tab-y',(selected.offsetTop+selected.offsetHeight-3)+'px');
      node.style.setProperty('--tab-width',selected.offsetWidth);
    };
    measure();const observer=new ResizeObserver(measure);observer.observe(node);
    for(const child of node.children)observer.observe(child);
    return()=>observer.disconnect();
  },[value]);
  return <div ref={root} {...props}>{children}<span className="moving-tab-line" aria-hidden="true"/></div>;
}

export function FilterPanel({value,onApply,children,tutorial,host}){
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(value);
  const id=useId(),trigger=useRef(null),motion=useDisclosureMotion(open,{side:!!host});
  const count=Object.values(value).filter(Boolean).length;
  const close=()=>{setOpen(false);trigger.current?.focus();};
  const set=(key,next)=>setDraft(old=>({...old,[key]:next,...(key==='course'?{major:''}:{})}));
  return <div className="record-filter-panel">
    <button ref={trigger} data-tutorial={open?undefined:tutorial} type="button" className="button record-filter-toggle" aria-expanded={open} aria-controls={id} onClick={()=>{if(open)close();else{setDraft({...value});setOpen(true);}}}><SlidersHorizontal size={17} aria-hidden="true"/>Filters{count>0&&<span key={count} className="record-filter-count">{count}</span>}<ChevronDownIcon open={open}/></button>
    {(form=>host?createPortal(form,host):form)(<form ref={motion.ref} hidden={!motion.visible} id={id} data-tutorial={open?tutorial:undefined} className="record-filter-body" aria-label="Filter records" onSubmit={event=>{event.preventDefault();onApply(draft);close();}} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}}}>
      {children(draft,set)}
      <div className="record-filter-actions"><button className="button primary" type="submit">Apply filters</button><button className="button" type="button" onClick={close}>Cancel</button><button className="button" type="button" onClick={()=>setDraft(Object.fromEntries(Object.keys(value).map(key=>[key,''])))}>Reset filters</button></div>
    </form>)}
  </div>;
}
function ChevronDownIcon({open}){return open?<ChevronLeft size={15} className="filter-collapse-icon" aria-hidden="true"/>:<ChevronRight size={15} className="filter-expand-icon" aria-hidden="true"/>;}

export function SortHeading({field,sortBy,direction,onSort,children}){
  const active=sortBy===field,Icon=active?(direction==='asc'?ArrowUp:ArrowDown):ArrowUpDown;
  return <th aria-sort={active?(direction==='asc'?'ascending':'descending'):undefined}><button type="button" className="record-sort-heading" onClick={()=>onSort(field,active&&direction==='asc'?'desc':'asc')}>{children}<Icon size={14} aria-hidden="true"/></button></th>;
}

export function TablePager({page,pages,total,size,onPage,busy=false,position='bottom',children,hideSinglePage=false}){
  return <div className="record-pager"><span>{total?`${(page-1)*size+1}-${Math.min(page*size,total)} of ${total} records`:'0 records'}</span>{children}{(!hideSinglePage||pages>1)&&<nav aria-label={'Table pagination '+position}><button type="button" className="icon-button" title="Previous page" aria-label="Previous page" disabled={busy||page<=1} onClick={()=>onPage(page-1)}><ChevronLeft size={18}/></button><span>Page {page} of {Math.max(1,pages)}</span><button type="button" className="icon-button" title="Next page" aria-label="Next page" disabled={busy||page>=pages} onClick={()=>onPage(page+1)}><ChevronRight size={18}/></button></nav>}</div>;
}

export function ActiveFilters({items,onRemove,onClear}){
  const [previous,setPrevious]=useState(items);
  const removed=previous.filter(item=>!items.some(current=>current.key===item.key));
  useEffect(()=>{
    if(!removed.length||matchMedia('(prefers-reduced-motion: reduce)').matches){setPrevious(items);return;}
    const timer=setTimeout(()=>setPrevious(items),150);
    return()=>clearTimeout(timer);
  },[items]);
  return items.length||removed.length?<div className="active-filters" aria-label="Active filters"><span className="active-filter-label">Active filters</span>{items.map(({key,label,value})=><button className="filter-token" type="button" key={key} onClick={()=>onRemove(key)} aria-label={'Remove '+label+' filter'}>{label}: {value}<X size={14} aria-hidden="true"/></button>)}{removed.map(({key,label,value})=><span key={key} className="filter-token filter-token-leaving" aria-hidden="true">{label}: {value}<X size={14}/></span>)}{onClear&&items.length>0&&<button type="button" className="filter-clear" onClick={onClear}>Clear all</button>}</div>:null;
}

// Suggestions reuse the current, debounced API response; selecting only searches.
export function ScopedSearch({label,value,onChange,placeholder,suggestions=[],loading=false,error=false,settled=true,tutorial,maxLength=120}){
  const id=useId(),[focused,setFocused]=useState(false),[active,setActive]=useState(-1);
  const options=settled&&!loading&&!error?suggestions.slice(0,6):[];
  const expanded=focused&&value.trim().length>=2;
  const choose=option=>{onChange(option.value);setFocused(false);setActive(-1);};
  return <div className="scoped-search" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)){setFocused(false);setActive(-1);}}}>
    <label htmlFor={id}>{label}</label><div className="scoped-search-input"><Search size={18} aria-hidden="true"/><input id={id} data-tutorial={tutorial} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded?id+'-list':undefined} aria-activedescendant={expanded&&active>=0&&options[active]?id+'-'+active:undefined} autoComplete="off" value={value} placeholder={placeholder} maxLength={maxLength} onFocus={()=>setFocused(true)} onChange={e=>{setActive(-1);setFocused(true);onChange(e.target.value);}} onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setFocused(false);setActive(-1);}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setFocused(true);setActive(i=>options.length?(e.key==='ArrowDown'?(i+1)%options.length:(i<=0?options.length-1:i-1)):-1);}
      if(e.key==='Enter'&&expanded&&options[active]){e.preventDefault();choose(options[active]);}
    }}/>{value&&<button type="button" className="icon-button" aria-label={'Clear '+label.toLowerCase()} onClick={()=>{onChange('');setActive(-1);document.getElementById(id)?.focus();}}><X size={16}/></button>}</div>
    {expanded&&<div className="search-suggestions"><ul id={id+'-list'} role="listbox" aria-label="Search suggestions">{options.map((option,i)=><li role="option" aria-selected={active===i} id={id+'-'+i} key={option.id} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(option)}>{option.label}<small>{option.detail}</small></li>)}</ul>{!options.length&&<p>{loading||!settled?'Searching...':error?'Suggestions unavailable. You can still search.':'No suggestions in the current results.'}</p>}</div>}
  </div>;
}
