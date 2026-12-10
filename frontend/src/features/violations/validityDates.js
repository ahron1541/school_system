export function minimumValidityEnd(start,currentDay){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return currentDay;
  const date=new Date(start+'T00:00:00Z');
  if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==start)return currentDay;
  date.setUTCDate(date.getUTCDate()+7);
  return [currentDay,date.toISOString().slice(0,10)].sort().at(-1);
}
