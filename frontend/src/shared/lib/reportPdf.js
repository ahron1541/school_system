import {jsPDF} from 'jspdf';
import {autoTable} from 'jspdf-autotable';
import seal from '../../assets/cvsu-logo.png';

export async function buildReportPdf(report){
  const orientation=report.landscape?'landscape':'portrait';
  const doc=new jsPDF({orientation,unit:'mm',format:'a4',compress:true});
  const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight(),margin=15;
  const generated=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short',hour12:true}).format(new Date());
  doc.setProperties({title:report.title,subject:report.scope,author:report.office||'CvSU Imus',creator:'CvSU Imus - School entry and records'});
  let logo;
  try{const response=await fetch(seal);if(response.ok)logo=new Uint8Array(await response.arrayBuffer());}catch{/* The office heading remains if the local seal is unavailable. */}
  function header(){
    if(logo)doc.addImage(logo,'PNG',margin,11,15,15);
    doc.setTextColor(30,74,55);doc.setFont('helvetica','bold');doc.setFontSize(12);
    doc.text('CAVITE STATE UNIVERSITY',margin+20,15);
    doc.setFontSize(9);doc.text('IMUS CAMPUS',margin+20,20);
    doc.setFont('helvetica','normal');doc.text(report.office||'ADMINISTRATION OFFICE',margin+20,25);
    doc.setDrawColor(35,100,75);doc.setLineWidth(.5);doc.line(margin,30,width-margin,30);
    doc.setFont('helvetica','bold');doc.setFontSize(14);doc.setTextColor(25,35,30);doc.text(report.title,margin,39);
  }
  header();
  let y=46;
  function text(value,{size=9,bold=false}={}){
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(55,65,60);
    const lines=doc.splitTextToSize(String(value??''),width-margin*2);
    for(const line of lines){if(y>height-24){doc.addPage();header();y=47;}doc.text(line,margin,y);y+=size*.44;}
    y+=2;
  }
  text(report.scope,{bold:true});
  text('Generated: '+generated+' (Asia/Manila)');
  for(const [label,value]of report.metadata||[])text(label+': '+value);
  const sections=report.sections||[{title:'Report details',head:report.csvRows?.[0]||[],body:report.csvRows?.slice(1)||[]}];
  for(const section of sections){
    if(y>height-48){doc.addPage();header();y=47;}
    y+=3;text(section.title,{size:10,bold:true});
    if(section.note)text(section.note);
    if(!section.body?.length){text('No matching records.');continue;}
    autoTable(doc,{startY:y,head:section.head?.length?[section.head]:undefined,body:section.body,
      margin:{top:46,right:margin,bottom:22,left:margin},theme:'grid',
      styles:{font:'helvetica',fontSize:report.landscape?8:9,cellPadding:2.2,overflow:'linebreak',lineColor:[218,225,221],lineWidth:.15,textColor:[30,40,35]},
      headStyles:{fillColor:[34,98,75],textColor:255,fontStyle:'bold'},
      alternateRowStyles:{fillColor:[246,249,247]},rowPageBreak:'avoid',
      didDrawPage:()=>{if(doc.internal.getCurrentPageInfo().pageNumber>1)header();}});
    y=doc.lastAutoTable.finalY+5;
  }
  if(report.notes)text(report.notes,{size:8});
  const total=doc.getNumberOfPages();
  for(let i=1;i<=total;i++){
    doc.setPage(i);doc.setDrawColor(200,210,204);doc.setLineWidth(.2);doc.line(margin,height-16,width-margin,height-16);
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(80,90,85);
    doc.text('Confidential - For authorized school personnel only',margin,height-11);
    doc.text('Page '+i+' of '+total,width-margin,height-11,{align:'right'});
  }
  return doc.output('blob');
}
