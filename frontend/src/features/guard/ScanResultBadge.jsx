import {CircleCheck,CircleHelp,TriangleAlert,CircleX,Info} from 'lucide-react';
import {scanBadge} from './scanBadge';
import './scan-result-badge.css';

const icons={accepted:CircleCheck,question:CircleHelp,warning:TriangleAlert,denied:CircleX,info:Info};
export default function ScanResultBadge({scan}){
  const {tone,icon,label}=scanBadge(scan),Icon=icons[icon];
  return <span className={'guard-result-badge guard-result-badge--'+tone}>
    <Icon size={16} aria-hidden="true"/><span>{label}</span>
  </span>;
}
