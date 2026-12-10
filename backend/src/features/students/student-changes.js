const columns={studentNo:'student_no',name:'full_name',course:'course',major:'major',year:'year_level',section:'section',classification:'classification',active:'active'};
function studentChanges(before,after,beforeProfile,afterProfile){
  const fields=Object.entries(columns).filter(([,column])=>(before?.[column]??'')!==(after[column]??'')).map(([key])=>key);
  function compare(oldValue,newValue,path){
    if(Array.isArray(oldValue)||Array.isArray(newValue)){
      if(JSON.stringify(oldValue||[])!==JSON.stringify(newValue||[]))fields.push(path);
    }else if((oldValue&&typeof oldValue==='object')||(newValue&&typeof newValue==='object')){
      for(const key of new Set([...Object.keys(oldValue||{}),...Object.keys(newValue||{})]))compare(oldValue?.[key],newValue?.[key],path+'.'+key);
    }else if((oldValue??'')!==(newValue??''))fields.push(path);
  }
  if(afterProfile!==undefined)compare(beforeProfile,afterProfile,'profile');
  if(fields.some(key=>/^profile\.(givenName|middleName|lastName|suffix)$/.test(key))){
    const index=fields.indexOf('name');if(index>=0)fields.splice(index,1);
  }
  const oldUid=before?.rfid_uid||'',newUid=after.rfid_uid||'';
  return {fields,rfid:oldUid===newUid?null:!newUid?'removed':oldUid?'updated':'registered'};
}
module.exports={studentChanges};
