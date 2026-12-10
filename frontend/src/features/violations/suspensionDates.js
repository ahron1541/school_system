import {manilaDate} from './reportDates.js';

export function nextDay(day){
  const date=new Date(day+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+1);
  return date.toISOString().slice(0,10);
}
export function suspensionErrors(start,end,today=manilaDate()){
  const errors={};
  if(!start||start<today)errors.suspensionStart='Choose today or a future start date.';
  if(!end||end<=today||end<=start)errors.suspensionEnd='Suspension end date must be after the start date and today.';
  return errors;
}
export const suspensionTimestamp=day=>new Date(day+'T00:00:00+08:00').toISOString();
export function suspensionState(restriction,now=Date.now()){
  if(restriction.releasedAt||restriction.state==='Released')return 'Released';
  if(new Date(restriction.endsAt).getTime()<=now)return 'Expired';
  if(new Date(restriction.startsAt).getTime()>now)return 'Scheduled';
  return 'Active';
}
