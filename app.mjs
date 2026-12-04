import {summarize} from './engine.mjs?v=20261204.2';
import {REPORT_SAMPLE} from './examples/report.mjs';
const $=id=>document.getElementById(id);
let importWarnings=[],busy=false,version=0;
const status=(message,error=false)=>{$('status').textContent=message;$('status').classList.toggle('error',error);};
const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
function invalidate(){version++;$('result-content').hidden=true;$('summary').value='';$('empty').hidden=false;$('history-note').hidden=true;$('audit').hidden=true;$('audit-body').replaceChildren();$('ignored').hidden=true;$('ignored-list').replaceChildren();$('issues-box').hidden=true;$('issues').replaceChildren();$('count').textContent='0 resultados';status('Fonte alterada. Gere o resumo para atualizar.');}
function generate(){
 if(busy)return;
 if(!$('source').value.trim()){status('Cole os resultados ou escolha um PDF primeiro.',true);$('source').focus();return;}
 const r=summarize($('source').value,{date:$('date').value,includeYear:$('year').checked});
 $('summary').value=r.text;$('empty').hidden=!!r.text;$('result-content').hidden=!r.text;
 $('count').textContent=`${r.count} resultado${r.count===1?'':'s'}`;$('collections').textContent=`${r.collections} coleta${r.collections===1?'':'s'} organizada${r.collections===1?'':'s'}`;
 const warnings=[...importWarnings,...r.issues.map(x=>x.message)];
 $('issues').replaceChildren(...[...new Set(warnings)].map(x=>node('li',x)));$('issues-box').hidden=!warnings.length;
 $('audit-body').replaceChildren(...r.records.map(e=>{const tr=document.createElement('tr');if(e.excluded)tr.className='excluded';tr.append(node('td',e.label),node('td',`${e.value}${e.excluded?' (fora do resumo)':''}`),node('td',e.source));return tr;}));
 $('audit').hidden=!r.records.length;$('audit-count').textContent=`(${r.records.length})`;
 $('ignored-list').replaceChildren(...r.ignored.map(e=>{const li=node('li',e.source);li.prepend(node('strong',`${e.reason} · linha ${e.line}`));return li;}));$('ignored').hidden=!r.ignored.length;$('ignored-count').textContent=`(${r.ignored.length})`;
 $('history-note').hidden=!r.historyOmitted;
 status(r.text?`${r.collections} coleta${r.collections===1?'':'s'} organizada${r.collections===1?'':'s'}. Confira os resultados antes de copiar.`:'Nenhum resultado extraído. Confira os avisos e o texto original.',!r.text);
}
function sample(){if(busy)return;$('source').value=REPORT_SAMPLE;$('date').value='';importWarnings=[];invalidate();generate();}
$('sample').addEventListener('click',sample);$('sample-empty').addEventListener('click',sample);$('generate').addEventListener('click',generate);
$('source').addEventListener('input',()=>{importWarnings=[];invalidate();});$('date').addEventListener('change',invalidate);$('year').addEventListener('change',()=>{if($('source').value.trim())generate();});
$('clear').addEventListener('click',()=>{version++;$('source').value='';$('summary').value='';$('pdf').value='';$('date').value='';$('year').checked=false;$('pdf-label').textContent='Escolher ou arrastar um PDF';importWarnings=[];invalidate();status('Tudo limpo. Os exames não foram salvos.');$('source').focus();});
$('copy').addEventListener('click',async()=>{if(!$('summary').value.trim())return;try{await navigator.clipboard.writeText($('summary').value);$('copy').textContent='Resumo copiado';setTimeout(()=>$('copy').textContent='Copiar resumo',1800);}catch{$('summary').focus();$('summary').select();status('Use Ctrl+C ou a opção Copiar do seu dispositivo para copiar o texto selecionado.');}});
function setBusy(value){busy=value;for(const id of ['generate','clear','sample','sample-empty','source','date','year','pdf','copy'])$(id).disabled=value;$('dropzone').setAttribute('aria-disabled',String(value));}
async function importPDF(file){
 if(busy||!file)return;
 if(!/\.pdf$/i.test(file.name)){status('Escolha um arquivo PDF.',true);return;}
 if(file.size>20*1024*1024){status('O limite desta versão é de 20 MB por PDF.',true);return;}
 setBusy(true);status('Abrindo PDF no navegador…');let doc,task;
 try{
  const pdfjs=await import('./vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
  task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href});doc=await task.promise;
  if(doc.numPages>80)throw Error('O limite desta versão é de 80 páginas por PDF.');
  const chunks=[],blank=[];
  for(let n=1;n<=doc.numPages;n++){
   status(`Lendo página ${n} de ${doc.numPages}…`);
   const page=await doc.getPage(n),content=await page.getTextContent(),lines=[];
   for(const item of content.items){if(!('str'in item)||!item.str.trim())continue;let line=lines.find(l=>Math.abs(l.y-item.transform[5])<2.5);if(!line){line={y:item.transform[5],items:[]};lines.push(line);}line.items.push({x:item.transform[4],text:item.str});}
   lines.sort((a,b)=>b.y-a.y);const text=lines.map(l=>l.items.sort((a,b)=>a.x-b.x).map(i=>i.text).join(' ')).join('\n');
   if(text.trim().length<15)blank.push(n);else chunks.push(text);
   page.cleanup();
  }
  if(!chunks.length)throw Error('Não encontrei texto selecionável. Este PDF pode ser escaneado; use OCR e cole o texto reconhecido.');
  $('source').value=chunks.join('\n\n');$('pdf-label').textContent='PDF importado · escolher outro';
  importWarnings=blank.length?[`Páginas sem texto aproveitável: ${blank.join(', ')}. Elas não foram incluídas.`]:[];
  invalidate();setBusy(false);generate();
 }catch(e){const message=e.name==='PasswordException'?'PDF protegido por senha. Abra uma cópia desbloqueada ou cole o texto.':e.message;status(`Não foi possível importar: ${message}`,true);}
 finally{try{if(task)await task.destroy();}finally{setBusy(false);$('pdf').value='';}}
}
$('pdf').addEventListener('change',e=>importPDF(e.target.files[0]));
for(const type of ['dragenter','dragover'])$('dropzone').addEventListener(type,e=>{e.preventDefault();if(!busy)$('dropzone').classList.add('dragover');});
for(const type of ['dragleave','drop'])$('dropzone').addEventListener(type,e=>{e.preventDefault();$('dropzone').classList.remove('dragover');});
$('dropzone').addEventListener('drop',e=>importPDF(e.dataTransfer.files[0]));
window.addEventListener('pagehide',()=>{$('source').value='';$('summary').value='';$('audit-body').replaceChildren();$('ignored-list').replaceChildren();});

