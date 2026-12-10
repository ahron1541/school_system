import {useEffect, useId, useRef, useState} from 'react';
import {CheckCircle2, Circle, Clock3, Info, TriangleAlert, UserRound} from 'lucide-react';
import Modal from './Modal';
import Photo from './Photo';
import './confirm-dialog.css';

const badgeIcons = {neutral: Clock3, pending: Clock3, success: CheckCircle2, minor: Circle, major: TriangleAlert};

export function ConfirmationBadge({tone = 'neutral', children}) {
  const Icon = badgeIcons[tone] || Clock3;
  return <span className={'confirmation-badge confirmation-badge-' + tone}>
    <Icon size={14} aria-hidden="true"/><span>{children}</span>
  </span>;
}

export default function ConfirmDialog({
  title, student, rows = [], remarks, callout, primaryLabel, onConfirm, onBack,
  isLoading = false, loadingLabel = 'Saving...', error = '',
}) {
  const calloutId = useId();
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const busy = isLoading || submitting;
  const failure = error || requestError;
  const tone = callout?.tone === 'warning' ? 'warning' : 'info';

  async function confirm() {
    if (locked.current || isLoading) return;
    locked.current = true;
    setSubmitting(true);
    setRequestError('');
    try {
      await onConfirm();
    } catch (failure) {
      if (mounted.current) setRequestError(failure?.message || 'The request could not be saved. Try again.');
    } finally {
      locked.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }

  return <Modal title={title} closeLabel="Back to edit" onClose={onBack} busy={busy}
    className="confirmation-dialog" compact focusTitle
    role={tone === 'warning' ? 'alertdialog' : 'dialog'} describedBy={callout ? calloutId : undefined}
    footer={<>
      <button type="button" className="button confirmation-back" disabled={busy} onClick={onBack}>Back to edit</button>
      <button type="button" className="button primary confirmation-primary" disabled={busy} onClick={confirm}>
        {busy ? loadingLabel : primaryLabel}
      </button>
    </>}>
    <div className="confirmation-student">
      <Photo className="confirmation-photo" src={student?.photoUrl} alt="" fallback={<UserRound size={28} aria-hidden="true"/>}/>
      <div><strong>{student?.name}</strong><span>{student?.id}</span></div>
    </div>
    <dl className="confirmation-rows">
      {rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
    </dl>
    <div className="confirmation-remarks">
      <span>Remarks</span>
      <blockquote><p>{remarks?.trim() || 'No remarks provided.'}</p></blockquote>
    </div>
    {callout && <section id={calloutId} className={'confirmation-callout confirmation-callout-' + tone}>
      <h3>{callout.title}</h3>
      <ul>{callout.items.map((item, index) => <li key={index}><Info size={14} aria-hidden="true"/><span>{item}</span></li>)}</ul>
    </section>}
    {failure && <div className="confirmation-error" role="alert">
      <p><TriangleAlert size={16} aria-hidden="true"/><span>{failure}</span></p>
      <button type="button" className="button" disabled={busy} onClick={confirm}>Try again</button>
    </div>}
    <span className="confirmation-announcement" role="status" aria-live="polite">{busy ? loadingLabel : ''}</span>
  </Modal>;
}
