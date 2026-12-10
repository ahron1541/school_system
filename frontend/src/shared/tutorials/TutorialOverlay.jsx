import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {allowedTutorials} from './definitions';
import './tutorial.css';

const find=id=>[...document.querySelectorAll('[data-tutorial]')].find(el=>el.dataset.tutorial===id&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
const visible=el=>{const b=el?.getBoundingClientRect();return b&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight;};
export default function TutorialOverlay({id,role,page,language='en',onClose,onHelp}){
  const t=(en,fil)=>language==='fil'?fil:en;
  const tutorial=allowedTutorials(role,language).find(t=>t.id===id);
  const [index,setIndex]=useState(0),[revision,setRevision]=useState(0),[acted,setActed]=useState(false),[layout,setLayout]=useState(null);
  const panel=useRef(null),previousFocus=useRef(document.activeElement),frame=useRef(0);
  const step=tutorial?.steps[index],done=!!tutorial&&!step,atPage=page===tutorial?.route;
  const dialogs=[...document.querySelectorAll('dialog[open]')],host=dialogs.at(-1)||document.body;
  const rawTarget=step&&(atPage?((step.opens&&find(step.opens))||find(step.target)):find('nav-'+tutorial.route));
  const target=!atPage&&!visible(rawTarget)?find('navigation-menu'):rawTarget;
  const targetDialog=target?.closest('dialog');
  const blocked=host!==document.body&&targetDialog!==host;
  const ready=step?.ready?find(step.ready)?.dataset.tutorialReady==='true':true;
  const canNext=atPage&&!blocked&&!!target&&(!step?.interaction||acted&&ready)&&(!step?.opens||!!find(step.opens));
  useLayoutEffect(()=>setRevision(n=>n+1),[]);
  useEffect(()=>{if(!tutorial)onClose();},[tutorial,onClose]);
  useEffect(()=>{
    const schedule=()=>{cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(()=>setRevision(n=>n+1));};
    const observer=new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('[data-tutorial-panel]')))schedule();});
    observer.observe(document.querySelector('.app-shell'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-tutorial-ready','open','aria-expanded','class']});
    const navObserver=new MutationObserver(schedule);const nav=document.querySelector('.sidebar');if(nav)navObserver.observe(nav,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();onClose();}};
    window.addEventListener('keydown',escape,true);
    return()=>{observer.disconnect();navObserver.disconnect();cancelAnimationFrame(frame.current);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);window.removeEventListener('keydown',escape,true);const old=previousFocus.current;const fallback=document.querySelector('dialog[open] button')||find('workspace-help');(old?.isConnected?old:fallback)?.focus({preventScroll:true});};
  },[onClose]);
  useEffect(()=>{setActed(false);},[index]);
  useEffect(()=>{
    if(!target||!step?.interaction)return;
    const action=()=>setActed(true);
    const events=step.event?[step.event]:['input','change'];
    events.forEach(event=>target.addEventListener(event,action));
    return()=>events.forEach(event=>target.removeEventListener(event,action));
  },[target,step]);
  useEffect(()=>{
    const observer=new ResizeObserver(()=>setRevision(n=>n+1));
    if(target)observer.observe(target);if(panel.current)observer.observe(panel.current);
    return()=>observer.disconnect();
  },[target,host]);
  useEffect(()=>{
    if(!target||blocked)return;
    target.classList.add('tutorial-target');
    if(!visible(target))target.scrollIntoView({block:'center',behavior:'instant'});
    return()=>target.classList.remove('tutorial-target');
  },[target,blocked,index]);
  useEffect(()=>{panel.current?.focus({preventScroll:true});},[index,host]);
  useLayoutEffect(()=>{
    if(!panel.current)return;
    const p=panel.current.getBoundingClientRect(),b=!blocked&&target?.getBoundingClientRect(),gap=12;
    let left=Math.max(gap,innerWidth-p.width-gap),top=gap;
    if(b){
      const spots=[{left:b.right+gap,top:b.top},{left:b.left-p.width-gap,top:b.top},{left:b.left,top:b.bottom+gap},{left:b.left,top:b.top-p.height-gap},
        {left:innerWidth-p.width-gap,top:innerHeight-p.height-gap},{left:gap,top:innerHeight-p.height-gap},{left:innerWidth-p.width-gap,top:gap}];
      const protectedBoxes=['validation-capture','validation-submit','validation-discard','validation-status','guard-connection'].map(find).filter(el=>el&&el!==target&&visible(el)).map(el=>el.getBoundingClientRect());
      const overlaps=(s,r)=>s.left<r.right&&s.left+p.width>r.left&&s.top<r.bottom&&s.top+p.height>r.top;
      const fit=spots.find(s=>s.left>=gap&&s.top>=gap&&s.left+p.width<=innerWidth-gap&&s.top+p.height<=innerHeight-gap&&!overlaps(s,b)&&!protectedBoxes.some(r=>overlaps(s,r)));
      if(fit){left=fit.left;top=fit.top;}
      else{top=b.top>innerHeight/2?gap:Math.max(gap,innerHeight-p.height-gap);}
    }
    setLayout({left,top});
  },[target,index,revision,blocked,host,done,acted]);
  if(!tutorial)return null;
  const move=delta=>{setActed(false);setIndex(n=>Math.max(0,n+delta));};
  return createPortal(<aside data-tutorial-panel className="tutorial-panel" style={layout||{top:12,right:12}} ref={panel} tabIndex={-1} aria-label={tutorial.title+' tutorial'}>
    <div aria-live="polite" aria-atomic="true"><small>{tutorial.title} / {done?t('Completed','Tapos na'):t(`Step ${index+1} of ${tutorial.steps.length}`,`Hakbang ${index+1} sa ${tutorial.steps.length}`)}</small><h2>{done?t('Tutorial completed','Tapos na ang gabay'):!atPage?t('Open ','Buksan ang ')+tutorial.route:step.title}</h2></div>
    <p>{done?t('You have finished the guidance. This does not confirm that any record was saved.','Tapos na ang gabay. Hindi ito patunay na may na-save na rekord.'):blocked?t('Finish or close the current dialog using its normal controls. Your tutorial is paused.','Tapusin o isara ang kasalukuyang dialog sa normal na paraan. Naka-pause ang gabay.'):!atPage?t('Open the highlighted navigation control, then choose the required page. Existing unsaved-work protections still apply.','Buksan ang naka-highlight na navigation at piliin ang pahina. Nananatili ang proteksyon sa unsaved work.'):!target?t('This control is not available yet. Finish loading or open the required section, then retry.','Hindi pa available ang control. Hintaying mag-load o buksan ang seksyon, pagkatapos subukan muli.'):step.text}</p>
    {!done&&step?.interaction&&atPage&&target&&<p className="tutorial-hint">{acted?(ready?t('Results updated. Continue when ready.','Na-update ang resulta. Magpatuloy kapag handa.'):t('Waiting for updated results...','Hinihintay ang bagong resulta...')):t('Change this control to continue. Focus alone does not complete this step.','Baguhin ang control para magpatuloy. Hindi sapat ang pag-focus lamang.')}</p>}
    {!done&&step?.opens&&atPage&&<p className="tutorial-hint">{t('Open the indicated form to continue. No submission is required.','Buksan ang tinutukoy na form. Hindi kailangang magsumite.')}</p>}
    <div className="tutorial-actions">{done?<><button type="button" className="button primary" onClick={onClose}>{t('Finish','Tapusin')}</button><button type="button" className="button" onClick={onHelp}>{t('Back to Help','Bumalik sa Help')}</button></>:<><button type="button" className="button" disabled={index===0} onClick={()=>move(-1)}>{t('Back','Bumalik')}</button>{(!target||blocked)&&<button type="button" className="button" onClick={()=>setRevision(n=>n+1)}>{t('Retry','Subukan muli')}</button>}<button type="button" className="button primary" disabled={!canNext} onClick={()=>move(1)}>{t('Next','Susunod')}</button></>}</div>
    <button type="button" className="button tutorial-cancel" onClick={onClose}>{t('Cancel tutorial','Isara ang gabay')}</button><small>{t('Closes guidance only. Forms, selected IDs and active scans remain unchanged.','Gabay lang ang isasara. Hindi mababago ang forms, selected IDs at active scans.')}</small>
  </aside>,host);
}
