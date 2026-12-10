import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import ResponsiveTable from '../../src/shared/components/ResponsiveTable';
import {SortHeading} from '../../src/shared/components/TableControls';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/features/students/student-records.css';
import '../../src/app/mobile.css';

function Fixture(){
 const [descending,setDescending]=useState(false),[opened,setOpened]=useState(false),[second,setSecond]=useState(false);
 return <main className="student-list app-shell">
  <h1>Fictional student records</h1>
  <button onClick={()=>setSecond(!second)}>Next page</button>
  <div className="table-scroll records-scroll"><ResponsiveTable className="student-records-table" aria-label="Student records">
   <thead><tr><th>Student ID</th><SortHeading field="name" sortBy="name" direction={descending?'desc':'asc'} onSort={()=>setDescending(!descending)}>Student</SortHeading><th>Program</th><th>Status</th><th>Actions</th></tr></thead>
   <tbody><tr><th colSpan={5} scope="rowgroup">Today</th></tr><tr><td>{second?'209900002':'209900001'}</td><td><button className="person-button" onClick={()=>setOpened(true)}><strong>{second?'FICTIONAL SECOND STUDENT':'DE LA CRUZ, FICTIONAL LONG STUDENT NAME FOR MOBILE REVIEW'}</strong></button></td><td>Bachelor of Science in Information Technology</td><td><span className="enrolled">Enrolled</span></td><td><button className="button" onClick={()=>setOpened(true)}>View details</button></td></tr><tr><td colSpan={5}>All records shown</td></tr></tbody>
  </ResponsiveTable></div>
  {opened&&<p role="status">Profile opened</p>}
 </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
