import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import ConfirmDialog, {ConfirmationBadge} from '../../src/shared/components/ConfirmDialog';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/loading.css';
import '../../src/app/modals.css';
import '../../src/app/motion.css';

const guard = {
  title: 'Submit this report?', student: {name: 'Aaron Estrada', id: '202601066'},
  rows: [
    {label: 'Offense', value: 'Lost ID'},
    {label: 'Incident date', value: 'Today, Nov 22, 2026'},
    {label: 'Reported by', value: 'Brian Christian R. Balloloy'},
    {label: 'Report to office by', value: 'Nov 26, 5:00 PM \u00b7 in 4 days'},
    {label: 'Severity', value: <ConfirmationBadge>Assessed by the Discipline Office</ConfirmationBadge>},
  ],
  remarks: 'DAAFAFS', primaryLabel: 'Submit report', loadingLabel: 'Submitting...',
  callout: {tone: 'warning', title: "You can't edit or delete this after submitting.", items: [
    'The Discipline Office will review it.', 'Submitting is not a finding of violation.',
  ]},
};
const officer = {
  title: 'Save this judgment?', student: {name: 'Angelo Abad', id: '202603588'},
  rows: [
    {label: 'Offense', value: 'Loitering'},
    {label: 'Severity', value: <ConfirmationBadge tone="minor">Minor</ConfirmationBadge>},
    {label: 'Judgment', value: <ConfirmationBadge tone="success">Cleared</ConfirmationBadge>},
    {label: 'Student visited the office', value: <ConfirmationBadge tone="success">Yes</ConfirmationBadge>},
  ],
  remarks: 'Asdaf', primaryLabel: 'Save judgment', loadingLabel: 'Saving...',
  callout: {tone: 'info', title: 'What happens next', items: [
    <>Case status changes: <ConfirmationBadge tone="pending">Pending</ConfirmationBadge> {'\u2192'} <ConfirmationBadge tone="success">Completed / cleared</ConfirmationBadge></>,
    'Recorded in the case audit history with your name and the time.',
  ]},
};

function Fixture() {
  const [kind, setKind] = useState(null);
  const [longContent, setLongContent] = useState(false);
  const sample = kind === 'officer' ? officer : guard;
  window.fixtureCalls ??= 0;
  async function confirm() {
    window.fixtureCalls++;
    await new Promise((resolve, reject) => { window.resolveFixture = resolve; window.rejectFixture = reject; });
    setKind(null);
  }
  return <>
    <main style={{padding:24, opacity:kind ? 0 : 1}}>
      <p>Fictional examples. Component preview only; no records are submitted.</p>
      <button className="button" onClick={() => setKind('guard')}>Open guard confirmation</button>
      <button className="button" onClick={() => setKind('officer')}>Open officer confirmation</button>
      <label><input type="checkbox" checked={longContent} onChange={event => setLongContent(event.target.checked)}/>Long content and missing photo</label>
    </main>
    {kind && <ConfirmDialog {...sample}
      student={longContent ? {...sample.student, name:'A very long compound student name '.repeat(8), photoUrl:'/__missing-student.png'} : sample.student}
      remarks={longContent ? 'A long factual observation about the reported incident. '.repeat(60) : sample.remarks}
      onConfirm={confirm} onBack={() => setKind(null)}/>}
  </>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
