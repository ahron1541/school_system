import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../../shared/lib/studentName';
import {ChevronRight,Pencil,Circle,CircleCheck} from 'lucide-react';
import Photo from '../../../shared/components/Photo';
import {SortHeading} from '../../../shared/components/TableControls';
import {shortProgram} from '../../../shared/lib/academicDisplay';
import {StudentActions,archiveDate} from './StudentArchive';

const yearLabel=value=>({'1':'1st Year','2':'2nd Year','3':'3rd Year','4':'4th Year'}[value]||value||'Year not specified');
export default function AdminStudentTable({items,rowOffset=0,sortBy,sortDirection,onSort,onSelect,onEdit,editing,onArchive,archived=false,actionsDisabled=false}){
 const heading=(field,label)=><SortHeading field={field} sortBy={sortBy} direction={sortDirection} onSort={onSort}>{label}</SortHeading>;
 return <ResponsiveTable className={'admin-students-table'+(archived?' has-archives':'')}><thead><tr data-tutorial="student-sort"><th>No.</th>{heading('studentNumber','Student ID')}{heading('name','Student')}{heading('program','Program · Year · Section')}{archived?<><th>Semester / Academic Year</th><th>Archived</th></>:<><th>RFID</th><th>Status</th></>}<th>Actions</th></tr></thead>
 <tbody>{items.map((student,index)=>{
  const classification=student.classification?.trim(),tag=classification?.toLowerCase(),RfidIcon=student.uid?CircleCheck:Circle;
  return <tr key={student.id}><td>{rowOffset+index+1}</td><td>{student.studentNo}</td><td><div className="admin-student-identity"><button type="button" className="person-button" aria-label={'View '+student.name} onClick={event=>onSelect(student,event.currentTarget.querySelector('.avatar'))}><Photo src={student.photo} className="avatar student-list-photo" fallback={student.name?.trim().charAt(0)||'?'} alt=""/><strong>{studentName(student)}</strong></button>{classification&&tag!=='regular'&&<span className={'student-classification '+(tag==='irregular'?'is-irregular':tag==='new'?'is-new':'')} title={'Classification: '+classification}>{classification}</span>}</div></td>
   <td><span>{shortProgram(student.course)}</span>{student.major&&<small className="cell-small">{student.major}</small>}<small className="cell-small">{yearLabel(student.year)} · {student.section?'Section '+student.section:'Section not specified'}</small></td>
   {archived?<><td>{student.archive?.semester_name}</td><td>{archiveDate(student.archive?.archived_at)}<small className="cell-small">{student.archive?.archived_by_name}</small></td></>:<><td><span className={'student-rfid-badge '+(student.uid?'is-registered':'')}><RfidIcon size={14} aria-hidden="true"/>{student.uid?'Registered':'Not registered'}</span></td><td><span className={'student-enrollment-badge '+(student.active?'is-enrolled':'')}>{student.active?'Enrolled':'Not enrolled'}</span></td></>}
   <td><StudentActions student={student} onSelect={onSelect} onEdit={onEdit} onArchive={onArchive} disabled={actionsDisabled||!!editing}/></td>
  </tr>;
 })}</tbody></ResponsiveTable>;
}
