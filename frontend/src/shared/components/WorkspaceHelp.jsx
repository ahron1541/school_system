import {Component,lazy,Suspense,useCallback,useEffect,useState} from 'react';
import {CircleHelp} from 'lucide-react';
import './workspace-help.css';
const ManualReader=lazy(()=>import('../manual/ManualReader'));
const TutorialOverlay=lazy(()=>import('../tutorials/TutorialOverlay'));
const languageKey='cvsu.manual.language';
const initialLanguage=()=>{try{return localStorage.getItem(languageKey)==='fil'?'fil':'en';}catch{return 'en';}};
class HelpBoundary extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<div className="tutorial-loading" role="alert"><p>{this.props.language==='fil'?'Hindi mabuksan ang gabay. Hindi nabago ang iyong gawain. Isara at subukan muli.':'Guidance could not open. Your work is unchanged. Close and try again.'}</p><button className="button" onClick={this.props.onClose}>{this.props.language==='fil'?'Isara':'Close'}</button></div>:this.props.children;}
}
export default function WorkspaceHelp({role,page}){
  const [open,setOpen]=useState(false),[tutorial,setTutorial]=useState(null),[language,setLanguage]=useState(initialLanguage),[blocked,setBlocked]=useState(false);
  const closeTutorial=useCallback(()=>setTutorial(null),[]);
  const close=useCallback(()=>setOpen(false),[]);
  const showHelp=useCallback(()=>{
    const capture=document.querySelector('[data-tutorial="validation-capture"]');
    const pending=document.querySelector('[data-tutorial="validation-table"] tbody tr');
    setBlocked(!!document.querySelector('dialog[open], [data-tutorial="student-form"], .registration-progress')||!!pending||capture?.textContent.includes('Stop scanning'));
    setTutorial(null);setOpen(true);
  },[page]);
  useEffect(()=>{window.addEventListener('workspace-help-open',showHelp);return()=>window.removeEventListener('workspace-help-open',showHelp);},[showHelp]);
  const changeLanguage=value=>{setLanguage(value);try{localStorage.setItem(languageKey,value);}catch{/* Help remains usable without storage. */}};
  const loading=<div className="tutorial-loading" role="status"><div className="manual-loading-shape" aria-hidden="true"/><p>{language==='fil'?'Binubuksan ang gabay...':'Opening guidance...'}</p><button className="button" onClick={()=>{close();closeTutorial();}}>{language==='fil'?'Kanselahin':'Cancel'}</button></div>;
  return <><button data-tutorial="workspace-help" className="button" onClick={showHelp}><CircleHelp size={17}/>Help</button>{(open||tutorial)&&<HelpBoundary key={open?'manual':tutorial} language={language} onClose={()=>{close();closeTutorial();}}><Suspense fallback={loading}>{open?<ManualReader role={role} page={page} language={language} onLanguage={changeLanguage} blocked={blocked} onClose={close} onTour={id=>{setOpen(false);setTutorial(id);}}/>:<TutorialOverlay id={tutorial} role={role} page={page} language={language} onClose={closeTutorial} onHelp={showHelp}/>}</Suspense></HelpBoundary>}</>;
}
