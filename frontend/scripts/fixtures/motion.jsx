import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useDisclosureMotion} from '../../src/shared/hooks/useDisclosureMotion';
import {ActiveFilters} from '../../src/shared/components/TableControls';
import Modal from '../../src/shared/components/Modal';
import AnimatedDetails from '../../src/shared/components/AnimatedDetails';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/modals.css';
import '../../src/app/polish.css';
import '../../src/app/motion.css';

function Fixture(){
  const [open,setOpen]=useState(false),motion=useDisclosureMotion(open);
  const [items,setItems]=useState([{key:'year',label:'Year',value:'2nd Year'},{key:'section',label:'Section',value:'A'}]);
  const [modal,setModal]=useState(false),[tab,setTab]=useState('Overview');
  return <main className="main-shell" style={{margin:0,padding:24,maxWidth:850}}><h1>Motion checks</h1>
    <button className="button" aria-expanded={open} aria-controls="filters" onClick={()=>setOpen(value=>!value)}>Filters</button>
    <section ref={motion.ref} id="filters" hidden={!motion.visible} className="record-filter-body"><label>Program<select><option>All programs</option></select></label></section>
    <ActiveFilters items={items} onRemove={key=>setItems(old=>old.filter(item=>item.key!==key))} onClear={()=>setItems([])}/>
    <AnimatedDetails><summary>Deadline history</summary><label>History draft<input defaultValue="Unchanged history draft"/></label><p>Recorded deadline information.</p></AnimatedDetails>
    <p data-testid="after-history">Following section</p>
    <button className="button" onClick={()=>setModal(true)}>Open review</button>
    {modal&&<Modal title="Review" onClose={()=>setModal(false)} footer={<button className="button" onClick={()=>setModal(false)}>Close</button>}><div className="case-review-layout"><nav>{['Overview','Timeline'].map(value=><button className="button" key={value} onClick={()=>setTab(value)}>{value}</button>)}</nav>{['Overview','Timeline'].map(value=><section key={value} role="tabpanel" hidden={tab!==value} aria-label={value}><label>{value} draft<input defaultValue="Preserved text"/></label></section>)}</div></Modal>}
  </main>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Fixture/></React.StrictMode>);
