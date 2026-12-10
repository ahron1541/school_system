export function reportDateSummary(filters,today){
 if(filters.period==='all')return 'All recorded dates through '+format(today);
 let from=filters.period==='custom'?filters.from:filters.anchor,to=filters.period==='custom'?filters.to:filters.anchor;
 if(!from||!to||!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to))return '';
 const day=new Date(from+'T00:00:00Z');
 if(Number.isNaN(day.getTime()))return '';
 if(filters.period==='month'){
  from=from.slice(0,8)+'01';to=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,0)).toISOString().slice(0,10);
 }else if(filters.period==='week'){
  day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);from=day.toISOString().slice(0,10);
  day.setUTCDate(day.getUTCDate()+6);to=day.toISOString().slice(0,10);
 }
 const toDate=['week','month'].includes(filters.period)&&to>=today&&from<=today;
 if(['week','month'].includes(filters.period)&&to>today)to=today;
 return (from===to?format(from):format(from)+' - '+format(to))+(toDate?' / '+(filters.period==='month'?'Month':'Week')+' to date':'');
}
function format(value){return new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(value+'T00:00:00Z'));}
