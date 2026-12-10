import React from 'react';
import {createRoot} from 'react-dom/client';
import GuardCases from '../../src/features/guard/GuardCases';
import '../../src/app/styles.css';
import '../../src/features/guard/guard.css';
import '../../src/features/guard/guard-workspace.css';
createRoot(document.getElementById('root')).render(<main className="guard-dashboard"><GuardCases studentId="fixture-student" onOpenCase={id=>window.openedCase=id}/></main>);
