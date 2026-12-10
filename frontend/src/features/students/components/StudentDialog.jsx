import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import Modal from '../../../shared/components/Modal';
import { Avatar } from '../../../shared/components/Status';
import { LoadingRegion, Skeleton } from '../../../shared/components/Loading';
import { api } from '../../../shared/lib/api';
import { transition } from '../../../shared/lib/motion';
import ActivityTable from '../../gate-activity/components/ActivityTable';
import PresenceHistory from '../../guard/PresenceCorrection';
import { personalFields, contactFields, levels, relatives, familyFields, schoolFields, ageFromBirth } from '../profile';
import '../students.css';
import SemesterValidation from './SemesterValidation';
import StudentCases from '../../violations/StudentCases';
import {ArchiveInformation} from './StudentArchive';

function Values({ fields, data }) {
  return <dl className="student-profile-values">{fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data?.[key] || 'Not provided'}</dd></div>)}</dl>;
}
export default function StudentDialog({ person, events=[],date, onClose, onEdit, showActivity = true,canValidate=false,onOpenCase }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('Overview');
  const [historyDate,setHistoryDate]=useState(()=>date||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date()));
  useEffect(() => {
    const controller = new AbortController(); let active = true;
    setDetail(null); setError('');
    api('/students/' + person.id, { signal: controller.signal }).then(result => { if (active) setDetail(result); }).catch(() => { if (active) setError('Unable to load student profile.'); });
    return () => { active = false; controller.abort(); };
  }, [person.id, attempt]);
  const current = detail || person, profile = detail?.profile;
  const privateAccess = detail && Object.hasOwn(detail, 'profile');
  const tabs = privateAccess ? ['Overview','Education','Family','Medical','RFID'] : ['Overview','RFID'];
  if(onOpenCase)tabs.push('Violations');
  if(canValidate)tabs.push('Archive Information');
  const records = events.filter(event => event.person.id === person.id);
  return <Modal className="profile-modal" title="Student profile" onClose={onClose} footer={({close})=><><button className="button" onClick={close}>Close</button>{onEdit && <button className="button primary" disabled={!detail || !!error} onClick={() => onEdit(detail)}>Edit student</button>}</>}>
    <div className="student-profile"><Avatar person={{...current,photo:detail?current.photo:person.photo}} large /><h2>{current.name}</h2><p>{current.studentNo}</p><p>{current.course||'Program not specified'}{current.major?' / '+current.major:''} / Year {current.year||'Not specified'}{current.section ? ' / Section ' + current.section : ''}</p><div className="profile-statuses" aria-label="Student status"><span className={'profile-status '+(current.active?'is-positive':'is-neutral')}>{current.active ? 'Enrolled' : 'Inactive'}</span><span className={'profile-status '+(current.uid?'is-positive':'is-neutral')}>RFID: {current.uid ? 'Registered' : 'Not registered'}</span></div></div>
    {error ? <div className="notice notice-error" role="alert">{error} <button className="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div> : !detail ? <LoadingRegion label="Retrieving student profile"><div className="student-profile-values">{Array.from({ length: 6 }, (_, index) => <div key={index}><Skeleton className="skeleton-secondary" /><Skeleton className="skeleton-name" /></div>)}</div></LoadingRegion> : <>
      <nav className="student-sections" aria-label="Student profile sections">{tabs.map(name => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={event => transition(()=>setTab(name),{target:event.currentTarget.closest('.modal-body').querySelector('.profile-tab-content'),after:()=>document.querySelector('.profile-modal .profile-tab-content'),enabled:tab!==name})}>{name}</button>)}</nav>
      <div className="profile-tab-content" key={tab}>{tab === 'Overview' && <><Values fields={[[ 'studentNo','Student ID'],['name','Full name'],['course','Course / program'],['major','Major'],['year','Year level'],['section','Section'],['classification','Classification']]} data={detail} />{privateAccess && <Values fields={[...personalFields, ['age','Age'], ...contactFields]} data={{ ...profile, age: ageFromBirth(profile?.dateOfBirth) }} />}
        {records.some(event => event.alert) && <div className="notice"><AlertCircle size={18} /><span>Active violation on record. Review the Violations module for details.</span></div>}
        {showActivity && <><h3 className="dialog-subheading">Entry history</h3><label className="date-field">History date (Manila)<input type="date" aria-label="Student history date" required value={historyDate} onChange={event=>setHistoryDate(event.target.value)}/></label><ActivityTable key={historyDate} date={historyDate} studentId={person.id} onSelect={()=>{}}/><PresenceHistory studentId={person.id}/></>}
      </>}
      {tab === 'Education' && privateAccess && levels.map(([key,label]) => <section className="profile-group" key={key}><h3>{label}</h3><Values fields={schoolFields} data={profile?.education?.[key]} /></section>)}
      {tab === 'Family' && privateAccess && <>{relatives.map(([key,label]) => <section className="profile-group" key={key}><h3>{label}</h3><Values fields={familyFields} data={profile?.family?.[key]} /></section>)}<h3>Siblings</h3>{profile?.family?.siblings?.length ? profile.family.siblings.map((item,index) => <section className="profile-group" key={index}><h4>Sibling {index+1}</h4><Values fields={familyFields} data={item} /></section>) : <p className="muted">Not provided</p>}</>}
      {tab === 'Medical' && privateAccess && <Values fields={[[ 'medication','Medication']]} data={profile} />}
      {tab === 'RFID' && canValidate && <SemesterValidation student={detail}/>}
      {tab === 'Archive Information' && canValidate && <ArchiveInformation studentId={detail.id}/>}
      {tab === 'Violations' && onOpenCase && <StudentCases studentId={detail.id} onOpen={onOpenCase}/>}
      {tab === 'RFID' && <><Values fields={[[ 'status','RFID status'],['uid','RFID UID']]} data={{ uid: detail.uid, status: detail.uid ? 'Registered' : 'Not registered' }} />{onEdit && <button className="button" onClick={() => onEdit(detail, 'RFID')}>{detail.uid ? 'Manage RFID' : 'Register RFID'}</button>}</>}
    </div></>}
  </Modal>;
}
