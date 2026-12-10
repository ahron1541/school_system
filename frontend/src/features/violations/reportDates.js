export function manilaDate(value=new Date()){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);
  const date=Object.fromEntries(parts.map(({type,value})=>[type,value]));
  return `${date.year}-${date.month}-${date.day}`;
}
export function reportPeriod(preset,today=manilaDate()){
  const end=new Date(today+'T00:00:00Z');
  if(preset==='week')end.setUTCDate(end.getUTCDate()-6);
  if(preset==='month')end.setUTCDate(1);
  return {from:end.toISOString().slice(0,10),to:today};
}
export function reportAge(value,now=Date.now()){
  const date=new Date(value).getTime();if(!Number.isFinite(date))return 'Date unavailable';
  if(date>now)return 'Future dated';
  const days=Math.floor((now-date)/86400000);
  return days===0?'Today':days===1?'1 day ago':days+' days ago';
}
