import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, CircleHelp } from 'lucide-react';
import { useUnloadWarning } from '../hooks/useFormDraft';
import { reducedMotion } from '../lib/motion';
import { lockPageScroll } from '../lib/scrollLock';

export default function Modal({ title, closeLabel, onClose, busy = false, dirty = false, lossWarning = '', formId, onSubmit, footer, children, compact = false, className = '', tutorialTarget, role = 'dialog', describedBy, focusTitle = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [confirmClose, setConfirmClose] = useState(false);
  const closing=useRef(false);
  const exitAnimation=useRef(null);
  const dismiss=()=>{
    if(closing.current)return;
    closing.current=true;
    const element=dialog.current;
    if(reducedMotion()||!element?.animate){onClose();return;}
    element.inert=true;
    const animation=element.animate([{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(8px) scale(.985)'}],{duration:170,easing:'ease-in',fill:'forwards'});
    exitAnimation.current=animation;
    animation.finished.then(()=>onClose()).catch(()=>{});
  };
  const close = () => { if (busy || confirmClose || closing.current) return; if (dirty || lossWarning) setConfirmClose(true); else dismiss(); };
  function trapFocus(event) {
    if(event.key!=='Tab')return;
    const controls=[...dialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')].filter(element=>element.getClientRects().length);
    if(!controls.length){event.preventDefault();dialog.current.focus();return;}
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&(document.activeElement===first||!controls.includes(document.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
  useUnloadWarning(dirty || busy);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    const unlock = lockPageScroll();
    element.showModal();
    element.querySelector('[data-initial-focus]')?.focus();
    return () => { exitAnimation.current?.cancel(); element.close(); unlock(); if (previous?.isConnected) previous.focus(); };
  }, []);
  const contents = <><div className="modal-body" data-tutorial={tutorialTarget}>{children}</div>{footer && <footer className="modal-footer">{typeof footer === 'function' ? footer({ close }) : footer}</footer>}</>;
  return <><dialog ref={dialog} role={role} aria-describedby={describedBy} aria-busy={busy || undefined} tabIndex={-1} onKeyDown={event=>{if(event.target.closest('dialog')===dialog.current)trapFocus(event);}} onClick={event=>{if(event.target!==dialog.current)return;const box=dialog.current.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close();}} className={'student-dialog app-modal' + (compact ? ' modal-compact' : '') + ' ' + className} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <header className="modal-header"><h2 id={titleId} tabIndex={focusTitle ? -1 : undefined} data-initial-focus={focusTitle || undefined}>{title}</h2><div style={{display:'flex',alignItems:'center',gap:8}}>{(tutorialTarget||className.includes('case-review')||className.includes('mis-modal'))&&!className.includes('manual-')&&<button type="button" className="icon-button" title="Help" aria-label="Help for this form" disabled={busy} onClick={()=>window.dispatchEvent(new Event('workspace-help-open'))}><CircleHelp size={19}/></button>}<button type="button" className="icon-button" aria-label={closeLabel || 'Close dialog'} title="Close" disabled={busy} onClick={close}><X size={19} /></button></div></header>
    {onSubmit ? <form id={formId} className="modal-form" onSubmit={onSubmit} aria-busy={busy} autoComplete="off">{contents}</form> : <div className="modal-form">{contents}</div>}
  </dialog>{confirmClose&&createPortal(<Modal compact title="Discard unsaved changes?" onClose={()=>setConfirmClose(false)} footer={<><button type="button" className="button" data-initial-focus onClick={()=>setConfirmClose(false)}>Keep editing</button><button type="button" className="button danger" onClick={onClose}>Discard changes</button></>}><p>{lossWarning||'You have changes that have not been saved.'}</p></Modal>,document.body)}</>;
}
