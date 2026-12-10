// Export only the currently rendered, authorized table, never hidden inputs or actions.
export function tableReport(table){
  const text=cell=>{
    const copy=cell.cloneNode(true);
    copy.querySelectorAll('input,select,textarea,svg,img,.avatar,[hidden],[aria-hidden="true"],.sr-only,.visually-hidden,[data-export-exclude]').forEach(node=>node.remove());
    copy.querySelectorAll('small,br').forEach(node=>node.before(' '));
    return copy.textContent.replace(/\s+/g,' ').trim();
  };
  const rows=Array.from(table.tBodies).flatMap(body=>Array.from(body.rows)).filter(row=>!row.hidden&&row.getAttribute('aria-hidden')!=='true'&&row.cells.length===table.tHead?.rows[0]?.cells.length);
  // An audit log's Action is data. Omit only action/selection columns with controls.
  const columns=Array.from(table.tHead?.rows[0]?.cells||[]).map((cell,index)=>({label:text(cell),index})).filter(c=>c.label&&!(/^(actions?|select)$/i.test(c.label)&&rows.some(row=>row.cells[c.index]?.querySelector('button,input,select'))));
  if(!columns.length||!rows.length)throw new Error('No displayed records to export.');
  if(rows.length>10000)throw new Error('Export is limited to 10,000 displayed rows.');
  const title=table.getAttribute('aria-label')||table.closest('[role="dialog"],[role="alertdialog"]')?.querySelector('h2')?.textContent||document.querySelector('main h1,.page-heading h1')?.textContent||'Table records';
  return {title,filename:'table-records',landscape:true,scope:'Displayed rows only, in the current order. Other pages are not included.',sections:[{title:'Displayed records',head:columns.map(c=>c.label),body:rows.map(row=>columns.map(c=>text(row.cells[c.index])))}]};
}
