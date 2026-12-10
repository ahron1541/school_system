// The existing endpoint returns 50 records. Display five ten-row pages per response.
export function gateRecordsPage(data,page){
  const offset=((page-1)%5)*10;
  return {events:(data?.events||[]).slice(offset,offset+10),pages:Math.max(1,Math.ceil((data?.pagination.total||0)/10))};
}
