import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {createCanvas} from '@napi-rs/canvas';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const outputs=new URL('../../output/export-backups/',import.meta.url);await mkdir(outputs,{recursive:true});
for(const [name,relative,expected]of [
  ['overview','../overview-redesign/overview-report.pdf','Gate and Records Summary'],
  ['gate','gate-report.pdf','Demo Student 124'],
  ['disciplinary','../reporting-ui/disciplinary-generated.pdf','Test Student 1099'],
]){
  const bytes=await readFile(new URL(relative,outputs)),pdf=await getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise;
  let text='';
  for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();text+=content.items.map(item=>item.str).join(' ')+'\n';}
  assert.ok(text.includes(expected),name+' missing last record/title');
  assert.ok(text.includes('CAVITE STATE UNIVERSITY'));assert.ok(text.includes('Page '+pdf.numPages+' of '+pdf.numPages));
  assert.ok(!text.includes('undefined'),name+' contains missing values rendered as undefined');
  if(name==='gate'){assert.ok(text.includes('8:30:00 AM'));assert.ok(text.includes('EXIT'));}
  for(const pageNumber of [...new Set([1,pdf.numPages])]){
    const page=await pdf.getPage(pageNumber),viewport=page.getViewport({scale:1.3}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    await writeFile(fileURLToPath(new URL(name+'-page-'+pageNumber+'.png',outputs)),canvas.toBuffer('image/png'));
  }
  console.log(name+': '+pdf.numPages+' A4 pages; text and final-record checks passed.');await pdf.cleanup();
}
