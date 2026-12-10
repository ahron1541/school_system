import {filipinoTours} from './filipino';
const all=['ADMIN','GUARD','DISCIPLINE','REGISTRAR'];
const step=(target,title,text,extra={})=>({target,title,text,...extra});
export const tutorials=[
  {id:'students',topic:'Finding a student',title:'Find a student',roles:all,route:'students',steps:[
    step('student-search','Search students','Enter a student name or number. Wait for the matching results.',{interaction:true,ready:'student-results'}),
    step('student-filters','Narrow the results','Choose a program, year, section or another filter. Results update immediately; active chips remain visible when More filters is closed.',{interaction:true,event:'change',ready:'student-results'}),
    step('student-sort','Sort the directory','Select a column heading to sort all matching students. Select it again to reverse the order.',{interaction:true,event:'click',ready:'student-results'}),
    step('student-page-size','Rows per page','Choose 10, 20 or 50 rows. Your search and filters stay in place.',{interaction:true,ready:'student-results'}),
    step('student-results','Review the results','Open the student you intend to review using their name or view button. No student is selected automatically. If there are no matches, adjust your filters.'),
  ]},
  {id:'registration',topic:'Adding or editing students',title:'Student registration and editing',roles:['ADMIN','REGISTRAR'],route:'students',steps:[
    step('student-add','Add a student','Choose Add student to inspect the registration form. Opening it does not save a record.',{opens:'student-form'}),
    step('student-form','Review the form','The form separates personal, academic, contact and additional information. Fill it only for an actual authorized registration. Existing student editing is available from their profile.'),
    step('student-save','Review before saving','Continue checks required fields. Create student or Save changes writes real records. You do not need to submit or fill in sample information to finish this tutorial.'),
  ]},
  {id:'rfid',topic:'Assigning an RFID',title:'RFID assignment',roles:['ADMIN','REGISTRAR'],route:'students',steps:[
    step('student-results','Choose the intended student','Open the student whose card you are authorized to assign. The walkthrough never chooses a student for you. Edit student leads to the RFID section.'),
    step('student-add','New student RFID','For new registrations, RFID capture is in Additional information. Start capture only when you intend to read a real card.'),
    step('student-results','Capture is not validation','Review the captured UID and save through the normal form. An assigned card is not automatically validated for the semester. A card assigned to another student cannot be reused.'),
  ]},
  {id:'validation',topic:'Validating student IDs',title:'Student ID validation',roles:['ADMIN'],route:'validation',steps:[
    step('validation-list','Selected IDs','Scan one student ID or several into the same list. Stop scanning, review the selected students, and confirm validation. Scanning alone does not validate an ID.'),
    step('validation-capture','Start or stop scanning','Start scanning creates a real capture request. Stop scanning ends capture but keeps collected students. This tutorial does neither.'),
    step('validation-status','Read the scanner status','Waiting for Admin Scanner is not proof that the reader is ready. Card received means capture was accepted, not that the ID was validated. You can finish this tutorial without hardware.'),
    step('validation-table','Review collected students','Check the names, student numbers and statuses. Select eligible students. Duplicate cards are suppressed. Remove actions appear in each row; an empty table is normal before scanning.'),
    step('validation-submit','Confirm validation','Validate selected IDs saves validations after your confirmation. If the response is unconfirmed, Retry submission retrieves the original result. This step never submits anything.'),
    step('validation-list','Discard versus cancel tutorial','Cancel and remove appears when at least two pending IDs are selected and asks for confirmation before clearing the list. Use a row trash button to remove one ID. Cancel tutorial only closes guidance.'),
  ]},
  {id:'semester',topic:'Setting the current semester',title:'Current semester settings',roles:['ADMIN'],route:'system',steps:[
    step('semester-settings','Check the current semester','Review the semester marked current. Enrollment and semester ID validation are different. Changing the current semester affects validation checks.'),
    step('semester-settings','Changes affect real operations','New semester creates a draft. Import CSV, Review activation and Activate semester are real administrative actions. No change is needed to finish this explanation. Midyear does not require ID validation.'),
  ]},
  {id:'overview',topic:'Understanding Overview',title:'Overview statistics',roles:['ADMIN'],route:'overview',steps:[
    step('overview-entry','Entry totals','Entry scans count accepted records. Unique students counts distinct students. Neither establishes current campus occupancy.'),
    step('overview-admin','Administrative totals','Pending violations are current cases across all dates. Unvalidated IDs count enrolled students with a registered RFID but no matching current-semester validation.'),
    step('overview-period','Reporting period','Choose a week or month containing the selected activity date. Weeks run Monday to Sunday in Asia/Manila. Counted reports include confirmed and legacy violations, excluding unreviewed, Reported/non-violation and dismissed records.'),
    step('overview-admin','Programs and reports','Violation types count reports; program summaries count distinct students using their current program. These are counts, not violation rates.'),
  ]},
  {id:'guard',topic:'Reading gate results',title:'Guard Post and entry results',roles:['ADMIN','GUARD'],route:'guard',steps:[
    step('guard-connection','Connection status','Check local backend/database and reader status. Public Internet availability is separate from local service availability.'),
    step('guard-legend','Understand the indicators','Use this legend and the private scan result. The scanner records ENTRY only. It does not verify exits or campus occupancy.'),
    step('guard-display','Separate public display','Open scan display opens another tab for the student-facing monitor. Keep disciplinary details on the private staff screen. The walkthrough remains here and does not open a tab for you.'),
  ]},
  {id:'report',topic:'Reporting a violation',title:'Report a violation',roles:['ADMIN','GUARD','DISCIPLINE'],route:'violations',steps:[
    step('violation-add','Open the reporting form','Choose New report to inspect the form. Opening it does not record a violation.',{opens:'violation-form'}),
    step('violation-form','Identify the student','Search for the intended student and confirm their number and academic details. Never select an unrelated student for practice.'),
    step('violation-form','Review details before reporting','Choose the violation type, or Other for a custom description. Classification is preliminary. Review the dates and remarks. Submit report saves a real report; no submission is required to finish this tutorial.'),
  ]},
  {id:'cases',topic:'Reviewing pending cases',title:'Find and review pending cases',roles:['ADMIN','DISCIPLINE'],route:'violations',steps:[
    step('case-status','Choose the case status','Pending shows unresolved cases. Cleared records remain in history. Dismissed records are excluded from counted violations.'),
    step('case-filters','Find the intended case','Use Filters to narrow the cases. Changes apply immediately. Remove an active chip or use Clear all to widen the results.'),
    step('case-results','Review history','Open a case you are authorized to review. Its history and remarks are private staff information. Viewing may mark its notification as read.'),
    step('case-results','Case actions','Only the Discipline Officer has decision controls in the enabled workflow. Review severity, judgment and remarks before Save decision. This tutorial never saves a decision.'),
  ]},
  {id:'reports',topic:'Weekly and monthly reports',title:'Disciplinary reports',roles:['DISCIPLINE'],route:'violations',steps:[
    step('case-report','Open reporting','Choose Weekly / monthly report to view the report controls.',{opens:'disciplinary-report'}),
    step('disciplinary-report','Choose a reporting period','Choose week or month and the academic filters. Weeks are Monday to Sunday in Asia/Manila. Wait for the report to load before exporting.'),
    step('disciplinary-report','Understand and export','Recorded reports, currently pending cases and counted reports have different meanings. Dismissed cases are excluded from counted reports. Export or print only for an authorized purpose; the tutorial does not download anything.'),
  ]},
];
export const allowedTutorials=(role,language='en')=>tutorials.filter(t=>t.roles.includes(role)).map(t=>language==='fil'?{...t,title:filipinoTours[t.id][0],steps:t.steps.map((s,i)=>({...s,title:filipinoTours[t.id][1][i][0],text:filipinoTours[t.id][1][i][1]}))}:t);
