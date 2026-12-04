// All parsing stays in the browser. Only explicitly printed results are used.
const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const countLabels = new Set(['Leuco', 'N', 'Linf', 'Plaq']);
const enzymes = new Set(['TGO', 'TGP', 'FA', 'GGT']);
const gasOrder = ['pH', 'pCO2', 'pO2', 'BIC', 'BE', 'SatO2', 'Lac', 'Na', 'K', 'Cai', 'Hb'];
const compactNames = new Map([
 ['hemoglobina', 'Hemoglobina'], ['hematocrito', 'Hematocrito'], ['leucocitos', 'Leucócitos'],
 ['neutrofilos', 'Neutrófilos'], ['neutrofilosabsolutos', 'Neutrófilos absolutos'],
 ['linfocitos', 'Linfócitos'], ['linfocitosabsolutos', 'Linfócitos absolutos'], ['plaquetas', 'Plaquetas'],
 ['sodio', 'Sódio'], ['potassio', 'Potássio'], ['creatinina', 'Creatinina'], ['ureia', 'Ureia'],
]);
const historyStart = /^(?:laudo evolutivo|resultados? anteriores?|historico\b|evolucao dos resultados)/;
const notesStart = /^(?:notas?(?:\s*\d+)?\s*[:.]|referencias?\s*[:.]|equacao utilizada)/;
const metadata = /^(?:material\s*[:.]|metodo\s*[:.]|amostra\s*[:.]|paciente\s*:|nome(?: social)?\s*:|data nasc\s*:|nascimento\s*:|sexo\s*:|idade\s*:|medico\s*:|solicitante\s*:|prontuario|cadastro\s*:|pedido\s*:|registro his|liberacao\s*:|hash laudo|visualize |paciente rede|responsavel tecnico|www\.|https?:|laboratorio de analises|laboratorio participante|exames de laboratorio|a analise dos laudos|observacao\b|normal do dia\s*:|valor de referencia\s*:|resultado impresso|\(\*\))/;

function normalizeLabel(line) {
 const colon = line.indexOf(':');
 if (colon < 0) return line;
 const compact = fold(line.slice(0, colon)).replace(/[.\s]/g, '');
 return compactNames.has(compact) ? compactNames.get(compact) + line.slice(colon) : line;
}

function dateOnLine(line, year, report) {
 const s = fold(line);
 if (report && /^\d+\s*\/\s*\d+$/.test(s.trim())) return null;
 const marker = s.search(/\b(?:coletad[oa](?:\s+em)?|colhid[oa](?:\s+em)?|(?:data\s+(?:da|de)\s+)?coleta|data(?:\s+da\s+amostra)?\s*:)/);
 if (marker < 0 && /liberacao|liberado|emissao|impressao|nascimento|cadastro|atendimento|pedido/.test(s)) return null;
 if (marker < 0 && !/^\s*\d{1,2}[/-]\d{1,2}/.test(s)) return null;
 const start = marker < 0 ? 0 : marker;
 const date = s.slice(start).match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/);
 if (!date) return null;
 const day = +date[1], month = +date[2];
 const yyyy = date[3] ? (date[3].length === 2 ? 2000 + +date[3] : +date[3]) : year;
 const calendar = new Date(Date.UTC(yyyy, month - 1, day));
 if (calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return {invalid: true};
 const endDate = start + date.index + date[0].length;
 const after = s.slice(endDate).split(/liberad|liberacao|emissao/)[0];
 const tm = after.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
 const time = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : '';
 return {
  day, month, year: yyyy, time, explicitYear: !!date[3],
  key: `${yyyy}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${time}`,
  sort: calendar.getTime() + (tm ? (+tm[1] * 60 + +tm[2]) * 60000 : 0),
  end: endDate + (tm ? tm.index + tm[0].length : 0),
  footer: /^(?:coletad[oa]|colhid[oa])\s+em\b/.test(s),
 };
}

function stripReference(text) {
 const n = fold(text).search(/\b(?:intervalo de referencia|valores? (?:de )?referencia|referencia|de\s*:|ate\s*:|de\s+[-+]?\d.*\bate\b|inferior a|acima de)\b/);
 return n < 0 ? text : text.slice(0, n);
}

function unitMatches(label, unit) {
 const s = fold(unit).replace(/\s/g, '');
 if (label === 'Hb') return /g\/(?:dl|l)/.test(s);
 if (label === 'Ht' || label === 'SatO2') return s.startsWith('%');
 if (countLabels.has(label)) return /(?:mil|k)?\/(?:mm[3³]|u[lℓ]|µl)/.test(s);
 if (label === 'pCO2' || label === 'pO2') return s.startsWith('mmhg');
 if (label === 'TP' || label === 'TTPA') return /^(?:s\b|seg|seconds)/.test(s);
 if (label === 'eTFG') return s.startsWith('ml/min');
 if (label === 'INR' || label === 'pH') return !s;
 if (enzymes.has(label)) return /^(?:u\/l|ui\/l)/.test(s);
 return /^(?:mg|mmol|g|umol|µmol|meq)\//.test(s);
}

export function createParser(rows, normalizeNumber, groups) {
 const specs = rows.map(([label, group, alias], order) => ({label, group, order, re: new RegExp(`(?<![a-z0-9])(?:${alias})(?![a-z0-9])`, 'gi')}));

 function labelsOn(line) {
  const all = [], s = fold(line);
  for (const spec of specs) {
   spec.re.lastIndex = 0;
   for (const match of s.matchAll(spec.re)) {
    if (spec.label === 'Mg' && /^\s*\//.test(s.slice(match.index + match[0].length))) continue;
    all.push({spec, start: match.index, end: match.index + match[0].length});
   }
  }
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const result = [];
  for (const item of all) if (!result.some(x => item.start < x.end && item.end > x.start)) result.push(item);
  return result;
 }

 function readValue(segment, spec) {
  let text = segment.replace(/^\s*(?:\([^)]{0,60}\))?\s*(?:(?:resultado|valor)\s*)?[:=.\s]*/i, '');
  if (/^(?:pendente|em andamento|nao realizado|sem resultado|aguardando)/.test(fold(text))) return {skip: 'Sem resultado', final: true};
  text = stripReference(text);
  // Spaces inside the percentage column are common in text extracted from PDFs.
  text = text.replace(/((?:\d\s*)+(?:[.,]\s*(?:\d\s*)+)?)\s*%/, value => value.replace(/\s/g, ''));
  const match = text.match(/^([<>≤≥]?\s*[+−-]?\d+(?:[.,]\d+)*)(?![\d.,])/);
  if (!match) return {skip: 'Valor não identificado'};
  let raw = match[1], unit = text.slice(match[0].length).trim();
  if (/^[-–]\s*\d/.test(unit)) return {skip: 'Intervalo sem resultado inequívoco', final: true};
  if (countLabels.has(spec.label) && unit.startsWith('%')) {
   const absolute = unit.match(/^%\s*([<>≤≥]?\s*[+−-]?\d+(?:[.,]\d+)*)\s*((?:mil\s*)?\/(?:mm[3³]|u[lL]|µ[lL]))/);
   if (!absolute) return {skip: 'Percentual: informar contagem absoluta, sem cálculo automático', final: true};
   raw = absolute[1]; unit = unit.slice(absolute.index + absolute[0].indexOf(absolute[2]));
  }
  if (/^\d/.test(unit)) return {skip: 'Múltiplas colunas numéricas; conferir no original', final: true};
  let value = normalizeNumber(raw, countLabels.has(spec.label));
  if (countLabels.has(spec.label) && /^(?:x\s*10\s*(?:\^?\s*3|\^?\s*9)|mil\b|k\b)/i.test(unit)) {
   if (/^[<>≤≥]/.test(value)) return {skip: 'Contagem com comparador e escala: conferir manualmente', final: true};
   value = String(Number(value) * 1000);
  }
  if (spec.label === 'Plaq' && !/^[<>≤≥]/.test(value) && Number(value) >= 1000) value = `${Number(value) / 1000}k`;
  if (enzymes.has(spec.label)) value = value.replace(/\.0+$/, '');
  return {value, unit};
 }

 return function summarize(text, options = {}) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const report = /exames de analises clinicas|coletad[oa]\s+em\s*\(|intervalo de referencia|laudo evolutivo/.test(fold(text));
  const issues = [], ignored = [], records = [], collections = new Map();
  const year = options.defaultYear || new Date().getFullYear();
  let current = options.date ? dateOnLine(`Data: ${options.date.split('-').reverse().join('/')}`, year, false) : null;
  let gas = '', activeExam = null, activeTitle = '', notes = false, history = false, historyOmitted = false, blocked = false;
  let batch = [], pending = [];

  function warn(message, source = '', line) { issues.push({message, source, line}); }
  function finishPending() {
   for (const p of pending) warn(`${p.spec.label}: valor não localizado no bloco do exame.`, p.source, p.line);
   pending = [];
  }
  function resetContext() { gas = ''; activeExam = null; activeTitle = ''; notes = false; }
  function add(spec, value, source, lineNo, gasType = gas) {
   if (blocked) return;
   const isGas = spec.group === 6 || !!gasType && ['Hb', 'Na', 'K', 'Cai', 'Lac', 'Glic'].includes(spec.label);
   const excluded = isGas && spec.label === 'Glic';
   const entry = {id: records.length, label: spec.label, value, group: isGas ? 6 : spec.group, order: spec.order,
    gas: isGas ? gasType || 'Gaso' : '', source, line: lineNo, date: current, collection: current?.key || 'unknown', excluded,
    reason: excluded ? 'Parâmetro adicional da gasometria, fora do formato compacto' : ''};
   records.push(entry); batch.push(entry);
   pending = pending.filter(p => p.spec.label !== spec.label);
  }
  function enqueue(spec, source, lineNo) {
   pending = pending.filter(p => p.spec.label !== spec.label);
   pending.push({spec, source, line: lineNo, gas});
  }
  function dateBatch(date, footer) {
   for (const e of batch) {
    e.date = date; e.collection = date?.key || 'unknown';
    if (footer) e.source += '\n' + footer;
    if (date?.invalid) {e.excluded = true; e.reason = 'Data de coleta inválida';}
   }
   batch = [];
  }

  for (let ix = 0; ix < lines.length; ix++) {
   const original = lines[ix].trim(), lineNo = ix + 1;
   if (!original) continue;
   let line = normalizeLabel(original), s = fold(line);
   if (report && /^\d+\s*\/\s*\d+$/.test(s)) continue; // Page numbers are never collection dates.
   if (historyStart.test(s)) {
    finishPending(); history = true; historyOmitted = true; resetContext();
    continue;
   }
   const gasHeader = /^gasometria\b|^gaso[av]\b/.test(s);
   const hemoHeader = /^hemograma\b/.test(s);
   const panelHeader = /^(?:bilirrubinas? totais e frac|proteinas? totais e frac|eritrograma\b|leucograma\b|funcao renal\b|funcao hepatica\b|bioquimica\b|coagulograma\b)/.test(s);
   const headerLabels = labelsOn(stripReference(line));
   const examHeader = /\b(?:intervalo de referencia|valor de referencia)\b/.test(s) && headerLabels[0]?.start === 0;
   if (history) {
    if (!gasHeader && !hemoHeader && !panelHeader && !examHeader && !/^(?:coleta|coletad[oa]|data\s+(?:da|de)\s+coleta)\b/.test(s)) continue;
    history = false;
   }
   const header = dateOnLine(line, year, report);
   if (header?.invalid) {
    finishPending(); warn('Data inválida; confira a coleta no original.', original, lineNo);
    if (/^coletad[oa]\s+em/.test(s)) dateBatch(header, original);
    else {batch = []; current = null; blocked = true;}
    resetContext(); continue;
   }
   if (header?.footer) {
    if (batch.length || pending.length) {finishPending(); dateBatch(header, original); resetContext();}
    else current = header; // A collection stamp may also precede the result rows.
    blocked = false;
    continue;
   }
   if (header) {
    finishPending(); batch = []; current = header; blocked = false; resetContext();
    line = line.slice(header.end).replace(/^[\s:()]+/, ''); s = fold(line);
    if (!line) continue;
   }
   if (/^exames de analises clinicas/.test(s)) {resetContext(); continue;}
   if (gasHeader || hemoHeader || panelHeader || examHeader) {
    finishPending(); resetContext();
    if (gasHeader) gas = /venosa|gasov\b/.test(s) ? 'GasoV' : /arterial|gasoa\b/.test(s) ? 'GasoA' : 'Gaso';
    else if (examHeader && !panelHeader) {activeExam = headerLabels[0].spec; activeTitle = original;}
    continue;
   }
   if (notesStart.test(s)) {notes = true; continue;}
   // Some reports print eGFR after the creatinine method/reference notes.
   // The formula in the explanatory text is never a result row.
   if (notes && !/[=×]/.test(line) && labelsOn(line)[0]?.start === 0 && labelsOn(line)[0]?.spec.label === 'eTFG') notes = false;
   if (gas && /^material\s*[:.]/.test(s)) {
    if (/arterial/.test(s)) gas = 'GasoA';
    else if (/venos[oa]/.test(s)) gas = 'GasoV';
   }
   if (notes || metadata.test(s) || /^[\s.\-–]+$/.test(s)) continue;
   if (/resultado[s]? anterior/.test(s)) {ignored.push({line: lineNo, source: original, reason: 'Histórico: não extraído'}); continue;}
   if (/^resultado\s*[:.]/.test(s) && activeExam) {
    const value = readValue(line.replace(/^resultado\s*[:.]*/i, ''), activeExam);
    if (value.value) add(activeExam, value.value, `${activeTitle}\n${original}`, lineNo);
    else if (!value.final) enqueue(activeExam, `${activeTitle}\n${original}`, lineNo);
    else if (value.skip !== 'Sem resultado') warn(`${activeExam.label}: ${value.skip}.`, original, lineNo);
    continue;
   }
   const labelText = stripReference(line), labels = labelsOn(labelText);
   // Only parse a clinical row, not an exam name mentioned inside a sentence or a formula.
   if (labels.length && labels[0].start === 0) {
    let used = false;
    for (let j = 0; j < labels.length; j++) {
     const item = labels[j], segment = labelText.slice(item.end, labels[j + 1]?.start ?? labelText.length);
     const value = readValue(segment, item.spec);
     if (value.value) {add(item.spec, value.value, original, lineNo); used = true;}
     else if (value.final) {
      if (value.skip !== 'Sem resultado') warn(`${item.spec.label}: ${value.skip}.`, original, lineNo);
      pending = pending.filter(p => p.spec.label !== item.spec.label);
     } else if (!segment.trim() || /^[\s.:/\-]*$/.test(segment) || /^(?:de\b|ate\b|acima\b)/.test(fold(segment).replace(/^[\s.:\-]*/, ''))) enqueue(item.spec, original, lineNo);
     else if (!labels.slice(j + 1).some(x => x.spec.label === item.spec.label)) warn(`${item.spec.label}: valor não identificado.`, original, lineNo);
    }
    if (!used && !pending.length) ignored.push({line: lineNo, source: original, reason: 'Sem resultado aproveitável'});
    continue;
   }
   if (pending.length && /^\s*(?:resultado\s*[:.]?\s*)?[<>≤≥+−-]?\s*\d/.test(line) && !/^\d+\s*\//.test(line)) {
    const candidates = pending.map(p => ({p, v: readValue(line, p.spec)})).filter(x => x.v.value && (unitMatches(x.p.spec.label, x.v.unit) || !x.v.unit && pending.length === 1));
    if (candidates.length === 1) {
     const {p, v} = candidates[0]; add(p.spec, v.value, `${p.source}\n${original}`, p.line, p.gas); continue;
    }
    if (candidates.length > 1) {warn('Valor separado do nome do exame com mais de uma associação possível.', original, lineNo); continue;}
   }
   if (/^[^:]{2,75}:\s*[-+<>≤≥]?\s*\d/.test(line)) ignored.push({line: lineNo, source: original, reason: 'Exame fora do formato compacto ou não reconhecido'});
  }
  finishPending();

  for (const e of records) {
   if (e.date?.invalid) continue;
   const key = e.date?.key || 'unknown';
   if (!collections.has(key)) collections.set(key, {...(e.date || {key, sort: -1}), entries: []});
   collections.get(key).entries.push(e);
  }
  for (const c of collections.values()) {
   // A gas calcium result is shown with renal/electrolytes when there is no separate serum calcium.
   const gasCalcium = c.entries.filter(e => e.label === 'Cai' && e.gas && !e.excluded);
   if (!c.entries.some(e => e.label === 'Cai' && !e.gas) && new Set(gasCalcium.map(e => e.gas + '/' + e.value)).size === 1) for (const e of gasCalcium) e.group = 1;
   const duplicates = new Map();
   for (const e of c.entries.filter(e => !e.excluded)) {
    const key = `${e.group}/${e.gas}/${e.label}`;
    if (!duplicates.has(key)) duplicates.set(key, []);
    duplicates.get(key).push(e);
   }
   for (const es of duplicates.values()) {
    if (new Set(es.map(e => Number(e.value.replace('k', '')) || e.value)).size > 1) {
     for (const e of es) {e.excluded = true; e.reason = 'Valores conflitantes na mesma coleta';}
     warn(`${es[0].label}: valores diferentes na mesma coleta. Excluídos do resumo; confira datas e horários.`, es.map(e => e.source).join(' / '));
    } else for (const e of es.slice(1)) {e.excluded = true; e.reason = 'Resultado repetido';}
   }
  }
  const cs = [...collections.values()].filter(c => c.entries.some(e => !e.excluded)).sort((a, b) => b.sort - a.sort);
  const multiYears = new Set(cs.filter(c => c.year).map(c => c.year)).size > 1;
  const output = [];
  for (const c of cs) {
   const fragments = [];
   for (let g = 0; g < groups.length; g++) {
    const es = c.entries.filter(e => !e.excluded && e.group === g).sort((a, b) => a.order - b.order);
    if (!es.length) continue;
    if (g === 6) {
     for (const type of [...new Set(es.map(e => e.gas))]) {
      const gasEntries = es.filter(e => e.gas === type).sort((a, b) => gasOrder.indexOf(a.label) - gasOrder.indexOf(b.label));
      fragments.push(`${type}: ${gasEntries.map(e => `${e.label} ${e.value}`).join(' ')}`);
      if (type === 'Gaso') warn('Gasometria sem tipo arterial/venoso identificado.', gasEntries[0].source);
     }
    } else fragments.push(es.map((e, ix) => `${e.label === 'eTFG' && es[ix - 1]?.label === 'Cr' ? '- ' : ''}${e.label} ${e.value}`).join(' '));
   }
   let label = c.day ? `${String(c.day).padStart(2, '0')}/${String(c.month).padStart(2, '0')}${options.includeYear || multiYears ? '/' + c.year : ''}` : 'Sem data';
   const sameDay = cs.filter(x => x.day === c.day && x.month === c.month && x.year === c.year).length > 1;
   if (c.time && (sameDay || options.includeTime)) label += ` ${c.time}`;
   else if (sameDay && c.day) label += ' (horário não informado)';
   if (!c.day) warn('Coleta sem data identificada. Informe a data manualmente ou ajuste o texto.');
   output.push(`${label}: ${fragments.join(' | ')}`);
  }
  return {text: output.join('\n'), records, issues, ignored, historyOmitted, collections: output.length, count: records.filter(e => !e.excluded).length};
 };
}
