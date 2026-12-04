// Extração determinística. Não usa IA, não interpreta resultados e não calcula exames.
export const GROUPS = ['Hemograma', 'Renal e eletrólitos', 'Hepático', 'Coagulação', 'Outros', 'Marcadores e culturas', 'Gasometria'];
const rows = [
 ['Hb',0,'hemoglobina|hb'],['Ht',0,'hematocrito|ht'],['Leuco',0,'leucocitos(?: totais)?|leucograma|leuco'],
 ['N',0,'neutrofilos(?: absolutos)?|neut(?:rofilos)?\\.? abs\\.?|n'],['Linf',0,'linfocitos(?: absolutos)?|linf'],['Plaq',0,'plaquetas|plaq'],
 ['Ur',1,'ureia|ur'],['Cr',1,'creatinina|cr'],['eTFG',1,'(?:taxa de filtracao glomerular(?: estimada)?|filtracao glomerular|etfg|egfr|tfg)'],
 ['Na',1,'sodio|na'],['K',1,'potassio|k'],['Cai',1,'calcio (?:ionizado|ionico)|cai|ica'],['Ca',1,'calcio(?: total)?|ca'],
 ['Mg',1,'magnesio|mg'],['P',1,'fosforo|fosfato|p'],['Cl',1,'cloreto|cloro|cl'],
 ['TGO',2,'aspartato aminotransferase|transaminase (?:glutamico oxalacetica|oxalacetica)|tgo|ast'],
 ['TGP',2,'alanina aminotransferase|transaminase (?:glutamico piruvica|piruvica)|tgp|alt'],
 ['FA',2,'fosfatase alcalina|fa'],['GGT',2,'gama(?:glutamiltransferase| glutamil transferase| gt)|gama-gt|ggt'],
 ['Bi',2,'bilirrubina indireta|bi'],['Bd',2,'bilirrubina direta|bd'],['Bt',2,'bilirrubina total|bt'],
 ['Pt',2,'proteinas totais|pt'],['Alb',2,'albumina|alb'],['INR',2,'inr|rni'],
 ['TP',3,'tempo de protrombina|tp'],['TTPA',3,'tempo de tromboplastina parcial ativada|ttpa|tppa'],['Fib',3,'fibrinogenio|fib'],
 ['Glic',4,'glicose|glicemia|glic'],['HbA1c',4,'hemoglobina glicada|hba1c'],['Amilase',4,'amilase'],['Lipase',4,'lipase'],
 ['CK',4,'creatino(?:fosfo)?quinase|cpk|ck'],['DHL',4,'desidrogenase latica|lactato desidrogenase|dhl|ldh'],
 ['TSH',4,'tsh'],['T4L',4,'t4 livre|t4l'],['Ferritina',4,'ferritina'],['B12',4,'vitamina b12|b12'],
 ['PCR',5,'proteina c[ -]reativa|pcr'],['PCT',5,'procalcitonina|pct'],['VHS',5,'velocidade de hemossedimentacao|vhs'],
 ['Trop',5,'troponina(?: [it])?|trop'],['BNP',5,'bnp'],['NT-proBNP',5,'nt-probnp'],['D-dim',5,'d[ -]dimero|d-dim'],
 ['pH',6,'ph'],['pCO2',6,'pco2'],['pO2',6,'po2'],['BIC',6,'bicarbonato|hco3(?:-)?|bic'],['BE',6,'excesso de bases|base excess|be'],['SatO2',6,'saturacao de o2|sato2|so2'],['Lac',5,'lactato|acido latico|lac'],
];
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const specs = rows.map(([label,group,alias],order) => ({label,group,order,re:new RegExp(`(?<![a-z0-9])(?:${alias})(?![a-z0-9])`,'gi')}));
const counts = new Set(['Leuco','N','Linf','Plaq']);
const gasOrder = ['pH','pCO2','pO2','BIC','BE','SatO2','Lac','Na','K','Cai','Hb'];

export function normalizeNumber(raw, count=false) {
 let s=raw.replace(/\s/g,'').replace(/[−–]/g,'-');
 if (s.includes(',')) s=s.replace(/\./g,'').replace(',','.');
 else if (count && /^[-+<>≤≥]*\d{1,3}(?:\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
 return s;
}

export function collectionHeader(line, defaultYear=new Date().getFullYear()) {
 const s=fold(line);
 if (/liberacao|emissao|impressao|nascimento|atendimento|pedido|resultado anterior/.test(s) && !/coleta|colhid/.test(s)) return null;
 const date=s.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}|\d{2}))?\b/);
 if (!date) return null;
 if (!/coleta|colhid|data(?:\s+da\s+amostra)?\s*:/.test(s) && !/^\s*\d{1,2}[\/-]\d{1,2}/.test(s)) return null;
 const day=+date[1],month=+date[2],year=date[3] ? (date[3].length===2?2000+ +date[3]:+date[3]) : defaultYear;
 const d=new Date(Date.UTC(year,month-1,day));
 if(d.getUTCMonth()!==month-1 || d.getUTCDate()!==day) return {invalid:true};
 const tm=s.slice(date.index+date[0].length).match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
 const time=tm?`${tm[1].padStart(2,'0')}:${tm[2]}`:'';
 return {day,month,year,explicitYear:!!date[3],time,key:`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')} ${time}`,sort:Date.UTC(year,month-1,day)+ (tm?(+tm[1]*60+ +tm[2])*60000:0)};
}

function findLabels(line) {
 const s=fold(line),all=[];
 for(const spec of specs) {
  spec.re.lastIndex=0;
  for(const match of s.matchAll(spec.re)) {
   if(spec.label==='Mg' && /^\s*\//.test(s.slice(match.index+match[0].length))) continue;
   all.push({spec,start:match.index,end:match.index+match[0].length});
  }
 }
 // Longest label wins when aliases overlap (e.g. hemoglobina glicada / hemoglobina).
 all.sort((a,b)=>a.start-b.start || b.end-a.end);
 const out=[];
 for(const item of all) if(!out.some(x=>item.start<x.end&&item.end>x.start)) out.push(item);
 return out;
}

function readValue(segment,spec) {
 let text=segment.replace(/^\s*(?:\([^)]{0,60}\))?\s*(?:(?:resultado|valor)\s*)?[:=\.\s]*/i,'');
 if (/^(?:pendente|em andamento|nao realizado|sem resultado|aguardando)/i.test(fold(text))) return {skip:'Sem resultado'};
 const m=text.match(/^([<>≤≥]?\s*[+−-]?\d+(?:[.,]\d+)*)(?![\d.,])/);
 if(!m) return {skip:'Valor não identificado'};
 let unit=text.slice(m[0].length);
 if(/^\s*[-–]\s*\d/.test(unit)) return {skip:'Intervalo sem resultado inequívoco'};
 if(counts.has(spec.label)&&/^\s*%/.test(unit)) return {skip:'Percentual: informar contagem absoluta, sem cálculo automático'};
 let value=normalizeNumber(m[1],counts.has(spec.label));
 if(counts.has(spec.label)&&/^\s*(?:x\s*10\s*(?:\^?\s*3|\^?\s*9)|mil\b|k\b)/i.test(unit)) {
  if(!/^[<>≤≥]/.test(value)) value=String(Number(value)*1000);
  else return {skip:'Contagem com comparador e escala: conferir manualmente'};
 }
 if(spec.label==='Plaq' && !/^[<>≤≥]/.test(value) && Number(value)>=1000) value=`${Number(value)/1000}k`;
 return {value,unit:unit.trim()};
}

export function summarize(text,options={}) {
 const issues=[],ignored=[],records=[],collections=new Map();
 let current=null,gas='',pending=null,blockedDate=false,history=false;
 const year=options.defaultYear || new Date().getFullYear();
 if(options.date) current=collectionHeader(`Data: ${options.date.split('-').reverse().join('/')}`,year);
 function collection() {
  const data=current||{key:'unknown',sort:-1,time:''};
  if(!collections.has(data.key)) collections.set(data.key,{...data,entries:[]});
  return collections.get(data.key);
 }
 function add(item,line,lineNo,value,group,gasType='') {
  const c=collection();
  const entry={id:records.length,label:item.label,value,group,order:item.order,gas:gasType,source:line,line:lineNo,collection:c.key,excluded:false};
  c.entries.push(entry);records.push(entry);
 }
 const lines=String(text).replace(/\r/g,'').split('\n');
 for(let ix=0;ix<lines.length;ix++) {
  let line=lines[ix].trim(); if(!line) continue;
  const original=line,s=fold(line),lineNo=ix+1;
  const h=collectionHeader(line,year);
  if(h?.invalid) {issues.push({line:lineNo,message:'Data inválida; resultados seguintes não foram associados a uma coleta.',source:original});current=null;blockedDate=true;pending=null;continue;}
  if(h) {current=h;gas='';pending=null;blockedDate=false;history=false;}
  if(/gasometria|gaso[av]\b/.test(s)) gas=/venosa|gasov\b/.test(s)?'GasoV':/arterial|gasoa\b/.test(s)?'GasoA':'Gaso';
  else if(/^(?:hemograma|funcao renal|bioquimica|funcao hepatica|coagulograma)/.test(s)) gas='';
  // Never extract historical columns. Preserve the entire original row for review.
  if(/^(?:resultados? anteriores?|historico|evolucao dos resultados)\b/.test(s)) history=true;
  if(history||/resultado[s]? anterior|historico|evolucao dos resultados/.test(s)) {ignored.push({line:lineNo,source:original,reason:'Histórico: não extraído'});pending=null;continue;}
  const ref=s.search(/\b(?:valores? (?:de )?referencia|referencia|intervalo de referencia)\b/);
  if(ref>=0) line=line.slice(0,ref);
  const labels=findLabels(line);
  if(blockedDate&&labels.length) {ignored.push({line:lineNo,source:original,reason:'Coleta com data inválida'});continue;}
  if(pending&&!labels.length) {
   const val=readValue(line,pending.spec);
   if(val.value && /^\s*(?:resultado\s*[:=]?\s*)?[<>≤≥+−-]?\s*\d/i.test(line) && !h && ref!==0) {
    add(pending.spec,`${pending.source}\n${original}`,pending.line,val.value,pending.group,pending.gas);pending=null;continue;
   }
   pending=null;
  }
  let used=false;
  for(let j=0;j<labels.length;j++) {
   const item=labels[j],spec=item.spec;
   let segment=line.slice(item.end,labels[j+1]?.start ?? line.length);
   const val=readValue(segment,spec);
   const isGas=spec.group===6||!!gas&&['Hb','Na','K','Cai','Lac'].includes(spec.label);
   const group=isGas?6:spec.group;
   const gasType=isGas?(gas||'Gaso'):'';
   if(val.value) {
    // More than one bare numeric column is ambiguous: a reference or historical value may be first.
    if(/^\d+(?:[.,]\d+)*(?:\s+\d|\s*$)/.test(val.unit)) {
     issues.push({line:lineNo,message:`${spec.label}: múltiplas colunas numéricas; conferir no original.`,source:original});continue;
    }
    add(spec,original,lineNo,val.value,group,gasType);used=true;
   } else if(labels.length===1 && !segment.trim()) pending={spec,source:original,line:lineNo,group,gas:gasType};
   else if(val.skip!=='Sem resultado') issues.push({line:lineNo,message:`${spec.label}: ${val.skip}.`,source:original});
  }
  if(!used && !h && !pending && line.trim() && !/^(?:hemograma|bioquimica|gasometria|funcao |coagulograma|laboratorio|pagina|material:|metodo:|amostra:|paciente:|nome:|nascimento:|sexo:|idade:|medico:|solicitante:|data de (?:liberacao|emissao)|valores? de referencia)/.test(s)) ignored.push({line:lineNo,source:original,reason:labels.length?'Sem resultado aproveitável':'Trecho não reconhecido'});
 }
 for(const c of collections.values()) {
  const keys=new Map();
  for(const e of c.entries) {
   const key=`${e.group}/${e.gas}/${e.label}`;
   if(!keys.has(key))keys.set(key,[]);keys.get(key).push(e);
  }
  for(const entries of keys.values()) {
   if(new Set(entries.map(e=>e.value)).size>1) {
    entries.forEach(e=>e.excluded=true);
    issues.push({message:`${entries[0].label}: valores diferentes na mesma coleta. Excluídos do resumo; confira datas e horários.`,source:entries.map(e=>e.source).join(' / ')});
   } else entries.slice(1).forEach(e=>e.excluded=true);
  }
 }
 const cs=[...collections.values()].sort((a,b)=>b.sort-a.sort);
 const multiYears=new Set(cs.filter(c=>c.year).map(c=>c.year)).size>1;
 const output=[];
 for(const c of cs) {
  const groups=[];
  for(let g=0;g<GROUPS.length;g++) {
   const entries=c.entries.filter(e=>!e.excluded&&e.group===g).sort((a,b)=>a.order-b.order);
   if(!entries.length)continue;
   if(g===6) {
    for(const type of [...new Set(entries.map(e=>e.gas))]) {
     const es=entries.filter(e=>e.gas===type).sort((a,b)=>gasOrder.indexOf(a.label)-gasOrder.indexOf(b.label));
     groups.push(`${type}: ${es.map(e=>`${e.label} ${e.value}`).join(' ')}`);
     if(type==='Gaso') issues.push({message:'Gasometria sem tipo arterial/venoso identificado.',source:es[0].source});
    }
   } else groups.push(entries.map(e=>`${e.label} ${e.value}`).join(' '));
  }
  if(!groups.length)continue;
  let label=c.day?`${String(c.day).padStart(2,'0')}/${String(c.month).padStart(2,'0')}${options.includeYear||multiYears?'/'+c.year:''}`:'Sem data';
  const sameDay=cs.filter(x=>x.day===c.day&&x.month===c.month&&x.year===c.year).length>1;
  if(c.time)label+=` ${c.time}`;
  else if(sameDay&&c.day)label+=' (horário não informado)';
  if(!c.day)issues.push({message:'Coleta sem data identificada. Informe a data manualmente ou ajuste o texto.',source:''});
  output.push(`${label}: ${groups.join(' | ')}`);
 }
 return {text:output.join('\n'),records,issues,ignored,collections:output.length,count:records.filter(e=>!e.excluded).length};
}

export const SAMPLE = `Coleta: 25/08/2026 08:30
Hemoglobina: 12,3 g/dL
Leucócitos: 5.010 /mm³
Neutrófilos absolutos: 2.460 /mm³
Plaquetas: 243.000 /mm³
Ureia: 32 mg/dL
Creatinina: 0,40 mg/dL
eTFG: >90 mL/min/1,73m²
Sódio: 138 mmol/L
Potássio: 4,1 mmol/L
TGO: 22 U/L
TGP: 18 U/L
PCR: 12 mg/L
Gasometria venosa
pH: 7,38
Bicarbonato: 31,4 mmol/L
Lactato: 1,3 mmol/L

Coleta: 24/08/2026 07:00
Hemoglobina: 11,9 g/dL
Leucócitos: 6.200 /mm³
Plaquetas: 231.000 /mm³
Creatinina: 0,52 mg/dL
PCR: 18 mg/L`;
