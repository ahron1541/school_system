import AnimatedDetails from '../../shared/components/AnimatedDetails';
import {useState} from 'react';
import {useRecords} from '../../shared/hooks/useRecords';

// Read-only replacement for the retired live correction surface.
export default function PresenceCorrection({studentId}) {
  const [open,setOpen]=useState(false);
  const record=useRecords('/gate/presence/'+studentId,open,0);
  return <AnimatedDetails onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Historical presence records</summary>
    {record.error?<p role="alert">{record.error}</p>:record.loading?<p role="status">Loading history...</p>:<>
      <p>Legacy status: <strong>{record.data?.status||'Not recorded'}</strong>. This does not indicate current campus presence.</p>
      {record.data?.history.map((item,index)=><p key={index}>{item.previous_status} to {item.new_status}: {item.reason} / {new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(item.created_at))}</p>)}
    </>}
  </AnimatedDetails>;
}
