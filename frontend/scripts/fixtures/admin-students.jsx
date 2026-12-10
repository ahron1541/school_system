import React from 'react';
import {createRoot} from 'react-dom/client';
import StudentsPage from '../../src/features/students/pages/StudentsPage';
import '../../src/app/styles.css';
createRoot(document.getElementById('root')).render(<StudentsPage role={new URLSearchParams(location.search).get('role')||'ADMIN'} privateAccess onSelect={student=>window.selected=student.id} onEdit={detail=>window.edited=detail}/>);
