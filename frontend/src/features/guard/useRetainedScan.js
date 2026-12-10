import {useEffect,useReducer} from 'react';

export const emptyScan = {scan:null,receivedAt:-Infinity,ids:[]};

// Keep the decision and identity together. Clearing preserves the replay cursor.
export function retainedScan(state,action){
  if(action.type==='clear')return {...state,scan:null};
  const scan=action.scan,time=Date.parse(scan?.receivedAt);
  if(!scan?.id||!Number.isFinite(time)||time<state.receivedAt)return state;
  if(time===state.receivedAt&&state.ids.includes(scan.id))return state;
  return {scan,receivedAt:time,ids:time===state.receivedAt?[...state.ids,scan.id]:[scan.id]};
}

export function useRetainedScan(incoming){
  const [state,dispatch]=useReducer(retainedScan,emptyScan);
  useEffect(()=>{if(incoming)dispatch({type:'scan',scan:incoming});},[incoming]);
  useEffect(()=>{
    const clear=()=>dispatch({type:'clear'});
    window.addEventListener('session-expired',clear);
    return()=>window.removeEventListener('session-expired',clear);
  },[]);
  return {scan:state.scan,clear:()=>dispatch({type:'clear'})};
}
