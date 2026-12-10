import {createContext,useContext,useEffect,useRef,useState} from 'react';
import Modal from './Modal';
const Context=createContext(null);
export const useConfirm=()=>useContext(Context);
export default function ConfirmProvider({children}){
  const [message,setMessage]=useState(''),[options,setOptions]=useState({}),resolve=useRef(null);
  const finish=answer=>{resolve.current?.(answer);resolve.current=null;setMessage('');};
  useEffect(()=>()=>resolve.current?.(false),[]);
  const confirm=(text,settings={})=>{if(resolve.current)return Promise.resolve(false);return new Promise(done=>{resolve.current=done;setOptions(settings);setMessage(text);});};
  return <Context.Provider value={confirm}>{children}{message&&<Modal compact title={options.title||'Leave student registration?'} onClose={()=>finish(false)} footer={<><button className="button" autoFocus onClick={()=>finish(false)}>{options.cancelLabel||'Keep editing'}</button><button className={options.destructive?"button confirm-danger":"button"} onClick={()=>finish(true)}>{options.confirmLabel||'Leave registration'}</button></>}><p style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{message}</p></Modal>}</Context.Provider>;
}
