import {Clock3,CircleCheck,CircleX,Info,TriangleAlert,CircleDashed} from 'lucide-react';
import {caseStatus} from './caseLabels';
export function CaseStatusBadge({record}){
  const Icon=record.status==='ACTIVE'?Clock3:record.status==='DISMISSED'?CircleX:record.judgment==='REPORTED'?Info:CircleCheck;
  return <span className={'case-label case-label--'+(record.status==='ACTIVE'?'pending':record.status==='DISMISSED'?'dismissed':'completed')}><Icon size={14} aria-hidden="true"/>{caseStatus(record)}</span>;
}
export function SeverityBadge({value}){
  const Icon=value==='MAJOR'?TriangleAlert:value==='MINOR'?Info:CircleDashed;
  return <span className={'case-label case-label--'+(value==='MAJOR'?'major':value==='MINOR'?'minor':'unassessed')}><Icon size={14} aria-hidden="true"/>{value==='MAJOR'?'Major':value==='MINOR'?'Minor':'Not assessed'}</span>;
}
