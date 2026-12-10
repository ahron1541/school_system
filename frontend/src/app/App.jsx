import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScanLine, LayoutDashboard, Users, Activity, Settings2, ChevronRight, Menu, X, Moon, Sun, LogOut, ShieldAlert, UserRound, Plus } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth';
import LoginPage from '../features/auth/LoginPage';
import AccountPage from '../features/auth/AccountPage';
import RequiredPasswordPage from '../features/auth/RequiredPasswordPage';
import AccountsPage from '../features/users/AccountsPage';
import { useRecords } from '../shared/hooks/useRecords';
import { BusyButton, Initialization } from '../shared/components/Loading';
import { useSystemStatus } from '../features/system/hooks/useSystemStatus';
import OverviewPage from '../features/admin/pages/OverviewPage';
import ActivityLogPage from '../features/admin/pages/ActivityLogPage';
import ActivityTable from '../features/gate-activity/components/ActivityTable';
import StudentsPage from '../features/students/pages/StudentsPage';
import IdValidationPage from '../features/students/pages/IdValidationPage';
import StudentDialog from '../features/students/components/StudentDialog';
import StudentForm from '../features/students/components/StudentForm';
import SystemPage from '../features/system/pages/SystemPage';
const ViolationsPage=lazy(()=>import('../features/violations/ViolationsPage'));
import SuccessNotice from '../shared/components/SuccessNotice';
import ToastHost, {notify} from '../shared/components/Toast';
import BrandLogo from '../shared/components/BrandLogo';
import WorkspaceHelp from '../shared/components/WorkspaceHelp';
import {workspaceLabel} from '../shared/lib/workspaceLabels';
import {transition} from '../shared/lib/motion';
import GuardPage from '../features/guard/GuardPage';
import ScanDisplay from '../features/guard/ScanDisplay';

import DraftRecovery from '../shared/components/DraftRecovery';
import CaseNotifications from '../features/violations/CaseNotifications';

const schoolDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const pages = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, roles: ['ADMIN'] },
  { id: 'guard', label: 'Guard post', icon: ScanLine, roles: ['ADMIN','GUARD'] },
  { id: 'activity', label: 'Gate activity', icon: Activity, roles: ['ADMIN','GUARD'] },
  { id: 'students', label: 'Students', icon: Users, roles: ['ADMIN','GUARD','REGISTRAR','DISCIPLINE'] },
  { id: 'validation', label: 'ID Validation', icon: ScanLine, roles: ['ADMIN'] },
  { id: 'violations', label: 'Violations', icon: ShieldAlert, roles: ['ADMIN','GUARD','DISCIPLINE'] },
  { id: 'system', label: 'System management', icon: Settings2, roles: ['ADMIN'] },
  { id: 'logs', label: 'Activity log', icon: Activity, roles: ['ADMIN'] },
  { id: 'users', label: 'Account management', icon: Users, roles: ['ADMIN'] },
  { id: 'account', label: 'Account settings', icon: UserRound, roles: ['ADMIN','GUARD','REGISTRAR','DISCIPLINE'] },
];
const homes = { ADMIN: 'overview', GUARD: 'guard', REGISTRAR: 'students', DISCIPLINE: 'violations' };
function workspaceRoute(hash, role) {
  if (hash === 'students/add' && ['ADMIN', 'REGISTRAR'].includes(role)) return hash;
  return pages.some(item => item.id === hash && item.roles.includes(role)) ? hash : homes[role];
}
const emptyRecords=[];
const readPreference = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const savePreference = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Preferences are optional. */ } };

function Workspace({ auth, theme, toggleTheme }) {
  const role = auth.user.role;
  const available = pages.filter((page) => page.roles.includes(role)).map(page=>({...page,label:workspaceLabel(page.id,role,page.label)}));
  // Temporary Admin sidebar simplification; route permissions remain unchanged.
  const sidebarPages = available.filter(item => role !== 'ADMIN' || !['guard', 'violations'].includes(item.id));
  const acceptedRoute = useRef(workspaceRoute(location.hash.slice(1), role));
  const [page, setPage] = useState(() => acceptedRoute.current.split('/')[0]);
  useEffect(()=>{
    const previous=history.scrollRestoration;
    history.scrollRestoration='manual';
    return()=>{history.scrollRestoration=previous;};
  },[]);
  useLayoutEffect(()=>{
    // Reset only accepted module navigation, not filtering, polling or modal close.
    window.scrollTo({top:0,left:0,behavior:'instant'});
    const main=document.getElementById('main-content');
    if(main){main.scrollTop=0;main.focus({preventScroll:true});}
  },[page]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => readPreference('sidebar-collapsed','false') === 'true');
  const [date, setDate] = useState(schoolDate);
  const [person, setPerson] = useState(null);
  const [form, setForm] = useState(() => acceptedRoute.current === 'students/add' ? {} : null);
  const leaveStudentForm = useRef(null);
  const leaveValidation = useRef(null);
  const navigationVersion=useRef(0);
  const [reportStudent, setReportStudent] = useState('');
  const [requestedCase,setRequestedCase]=useState(null);
  const caseSummary=useRecords('/violations/summary',['ADMIN','DISCIPLINE'].includes(role),15000);
  function openCase(id){setRequestedCase(id);location.hash='violations';}
  function openPending(){const url=new URL(location.href);for(const key of [...url.searchParams.keys()])if(key.startsWith('offense_'))url.searchParams.delete(key);history.replaceState(null,'',url);window.dispatchEvent(new PopStateEvent('popstate'));location.hash='violations';}
  const studentRecords = useRecords('/students', ['students','guard'].includes(page));
  const eventRecords = useRecords('/entry-logs/history?date=' + encodeURIComponent(date), role==='ADMIN'&&page==='overview');
  const summaryRecords=useRecords('/entry-logs/summary?date='+encodeURIComponent(date),role==='ADMIN'&&page==='overview');
  const data = { students: studentRecords.data || emptyRecords, events: eventRecords.data?.items || emptyRecords };
  const refresh = () => Promise.all([studentRecords.refresh(), eventRecords.refresh(),summaryRecords.refresh()]);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const logoutPending = useRef(false);
  const system = useSystemStatus(role === 'ADMIN'&&['overview','system'].includes(page));
  useEffect(() => {
    if (location.hash.slice(1) !== acceptedRoute.current) history.replaceState(null, '', '#' + acceptedRoute.current);
    const navigate = async () => {
      const version=++navigationVersion.current;
      const target = workspaceRoute(location.hash.slice(1), role);
      if (target === acceptedRoute.current) {
        if (location.hash.slice(1) !== target) history.replaceState(null, '', '#' + target);
        return;
      }
      // Browser navigation dismisses the top dialog through its normal dirty/busy checks.
      const dialogs = document.querySelectorAll('dialog[open]');
      const dialog = dialogs[dialogs.length - 1];
      if (dialog) {
        history.pushState(null, '', '#' + acceptedRoute.current);
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        return;
      }
      for (const guard of [leaveValidation, leaveStudentForm]) {
        const allowed = !guard.current || await guard.current();
        if (version !== navigationVersion.current) return;
        if (!allowed) { history.pushState(null, '', '#' + acceptedRoute.current); return; }
      }
      if(version!==navigationVersion.current)return;
      acceptedRoute.current = target;
      if (location.hash.slice(1) !== target) history.replaceState(null, '', '#' + target);
      const next = target.split('/')[0];
      transition(()=>{setPage(next);setMenuOpen(false);setPerson(null);setFeedback('');setForm(target === 'students/add' ? {} : null);},
        {enabled:false});
    };
    addEventListener('hashchange', navigate);
    const escape = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    addEventListener('keydown', escape);
    return () => { removeEventListener('hashchange', navigate); removeEventListener('keydown', escape); };
  }, [role]);
  const title = available.find((item) => item.id === page)?.label || 'Overview';
  const canEdit = ['ADMIN','REGISTRAR'].includes(role);
  function openRegistration() { location.hash = 'students/add'; }
  function closeRegistration() {
    // Explicit return replaces the child route so Back cannot reopen a completed form.
    acceptedRoute.current = 'students';
    history.replaceState(null, '', '#students');
    setForm(null);
    studentRecords.refresh();
  }
  function collapse() { setCollapsed(!collapsed); savePreference('sidebar-collapsed', String(!collapsed)); }
  async function logout() { if (logoutPending.current || (leaveStudentForm.current && !await leaveStudentForm.current()) || (leaveValidation.current && !await leaveValidation.current())) return; logoutPending.current = true; setSigningOut(true); setActionError(''); try { await auth.logout(); location.hash = 'login'; } catch (error) { setActionError(error.message); } finally { logoutPending.current = false; setSigningOut(false); } }
  function download() { window.location.assign('/api/entry-logs/export?date='+encodeURIComponent(date)); }
  function openStudent(student,source){
    const image=source?.querySelector('img');
    transition(()=>setPerson(student),{kind:'portrait',target:source,enabled:page==='students'&&!!image?.complete&&image.naturalWidth>0,
      after:()=>{const avatar=document.querySelector('.profile-modal .student-profile .avatar'),photo=avatar?.querySelector('img');return photo?.complete&&photo.naturalWidth>0&&photo.src===image?.src?avatar:null;}});
  }
  return <div data-role={role} className={'app-shell ' + (collapsed ? 'sidebar-collapsed' : '')}>
    <ToastHost/>
    <a href="#main-content" className="skip-link" onClick={(event) => { event.preventDefault(); document.getElementById('main-content').focus(); }}>Skip to content</a>
    {menuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={'sidebar ' + (menuOpen ? 'is-open' : '')}>
      <div className="sidebar-header"><a href={'#' + homes[role]} className="brand" title="Cavite State University - Imus Campus"><BrandLogo/><span className="brand-text">CvSU Imus<small>School entry & records</small></span></a><button className="icon-button sidebar-toggle" onClick={collapse} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} aria-controls="workspace-navigation"><ChevronRight size={18}/></button><button className="icon-button sidebar-mobile-close" aria-label="Close sidebar" title="Close sidebar" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav id="workspace-navigation" aria-label="Main navigation">{sidebarPages.map(({ id, label, icon: Icon }) => <a key={id} data-tutorial={'nav-'+id} href={'#' + id} title={collapsed ? label : undefined} aria-label={label} aria-current={page === id ? 'page' : undefined} className={page === id ? 'nav-active' : ''}><Icon size={18} /><span>{label}{id==='violations'&&caseSummary.data?.pending>0&&!caseSummary.error&&<b className="case-nav-count" title="Pending cases">{caseSummary.data.pending}</b>}</span></a>)}</nav>
      <div className="sidebar-bottom"><div className="admin-profile"><span className="admin-avatar">{auth.user.fullName.split(' ').slice(0,2).map((part) => part[0]).join('')}</span><span className="profile-text"><strong>{auth.user.fullName}</strong><small>{role}</small></span></div><BusyButton className="logout-button" onClick={logout} busy={signingOut} busyLabel="Signing out..." icon={LogOut} title="Log out" aria-label="Log out">Log out</BusyButton></div>
    </aside>
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><button data-tutorial="navigation-menu" className="icon-button mobile-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button><span>{role === 'ADMIN' ? 'Administration' : role === 'GUARD' ? 'Guard workspace' : role === 'REGISTRAR' ? 'Registrar workspace' : 'Discipline workspace'}</span><ChevronRight size={14} /><strong>{title}</strong></div><div className="topbar-actions"><WorkspaceHelp role={role} page={page}/>{['ADMIN','DISCIPLINE'].includes(role)&&<CaseNotifications currentUserId={auth.user.id} resource={caseSummary} onOpen={openCase} onPending={openPending}/>}<button className="icon-button" title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button></div></header>
      <main id="main-content" tabIndex={-1}>
        {feedback && <SuccessNotice key={feedback} message={feedback} onDismiss={()=>setFeedback('')}/>}
        {actionError && <div className="notice notice-error" role="alert">{actionError}</div>}
        {page === 'students' && canEdit && !form && <DraftRecovery userId={auth.user.id} feature="students" onResume={draft => draft?.student ? setForm(draft) : openRegistration()} />}
        {page==='activity' && <div className="page-heading"><div><h1>Gate Activity Logs</h1><p>All scan attempts / Asia/Manila</p></div><div className="heading-actions"><label className="date-field"><span className="sr-only">Activity date</span><input type="date" aria-label="Activity date" required value={date} onChange={(event) => setDate(event.target.value)} /></label></div></div>}
        {page === 'users' ? <AccountsPage auth={auth} /> : page === 'guard' ? <GuardPage onViewStudent={openStudent} onPending={openPending} onOpenCase={openCase} students={data.students} onReport={(id) => { setReportStudent(id); location.hash = 'violations'; }} /> : page === 'system' ? <SystemPage system={system} /> : page === 'account' ? <AccountPage auth={auth} theme={theme} toggleTheme={toggleTheme} /> : <>
          {page === 'overview' && <OverviewPage summaryResource={summaryRecords} system={system} date={date} onDateChange={setDate} onGateExport={download} onPending={openPending} />}
          {page === 'activity' && <ActivityTable key={date} date={date} onSelect={setPerson} scans />}
          {page === 'students' && (!form || form.student) && <StudentsPage role={role} loading={studentRecords.loading} students={data.students} privateAccess={canEdit} onAdd={canEdit ? openRegistration : undefined} onSelect={openStudent} onEdit={role==='ADMIN'?detail=>setForm({student:detail}):undefined} />}
        </>}
        {page === 'students' && form && !form.student && <StudentForm currentUserId={auth.user.id} leaveGuard={leaveStudentForm} onClose={closeRegistration} onSaved={() => studentRecords.refresh()} onView={saved => { closeRegistration(); setPerson(saved); }} />}
        {page==='validation'&&<IdValidationPage leaveGuard={leaveValidation}/>}
        {page==='logs'&&<ActivityLogPage/>}
        {page==='violations'&&<Suspense fallback={<p role="status">Loading violations...</p>}><ViolationsPage user={auth.user} initialStudentId={reportStudent} caseSummary={['ADMIN','DISCIPLINE'].includes(role)?caseSummary:undefined} requestedCase={requestedCase} onCaseOpened={()=>setRequestedCase(null)} onChanged={()=>setReportStudent('')}/></Suspense>}
        <footer className="page-footer"><span>Cavite State University / Imus Campus</span><span>School entry and student records</span></footer>
      </main>
    </div>
    {person && <StudentDialog canValidate={role === 'ADMIN'} onOpenCase={['ADMIN','DISCIPLINE'].includes(role)?id=>{setPerson(null);openCase(id);}:undefined} key={person.id} person={person} date={date} events={data.events} showActivity={['ADMIN','GUARD'].includes(role)} onClose={() => setPerson(null)} onEdit={canEdit ? (detail, section) => { setForm({ student: detail, section }); setPerson(null); } : undefined} />}
    {form?.student && <StudentForm currentUserId={auth.user.id} leaveGuard={leaveStudentForm} student={form.student} initialSection={form.section} onClose={() => { setForm(null); studentRecords.refresh(); }} onSaved={(saved,message) => { setForm(null); setFeedback(message); refresh(); }} />}
  </div>;
}

export default function App() {
  const auth = useAuth();
  const [theme, setTheme] = useState(() => readPreference('theme','light'));
  useEffect(() => { document.documentElement.dataset.theme = theme; savePreference('theme', theme); }, [theme]);
  function toggleTheme() { setTheme((value) => value === 'dark' ? 'light' : 'dark'); }
  if (auth.loading) return <Initialization />;
  if (new URLSearchParams(location.search).get('display') === '1') {
    if (!auth.user || auth.user.mustChangePassword || !['ADMIN','GUARD'].includes(auth.user.role)) return <div className="scan-display"><div className="scan-idle" role="status"><h1>Display locked</h1><p>Sign in as guard on the main screen, then reopen this display.</p></div></div>;
    return <ScanDisplay theme={theme} toggleTheme={toggleTheme} />;
  }
  if (!auth.user) return <LoginPage auth={auth} theme={theme} toggleTheme={toggleTheme} />;
  if (auth.user.mustChangePassword) return <RequiredPasswordPage auth={auth} theme={theme} toggleTheme={toggleTheme} />;
  return <Workspace key={auth.user.id} auth={auth} theme={theme} toggleTheme={toggleTheme} />;
}
