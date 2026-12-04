import {createParser} from './report-parser.mjs?v=20261204.2';
// Extração determinística. Não usa IA, não interpreta resultados e não calcula exames.
export const GROUPS = ['Hemograma', 'Renal e eletrólitos', 'Hepático', 'Coagulação', 'Outros', 'Marcadores e culturas', 'Gasometria'];
const rows = [
 ['Hb',0,'hemoglobina|hb'],['Ht',0,'hematocrito|ht'],['Leuco',0,'leucocitos(?: totais)?|leuco'],
 ['N',0,'neutrofilos(?: absolutos)?|neut(?:rofilos)?\\.? abs\\.?|n'],['Linf',0,'linfocitos(?: absolutos)?|linf'],['Plaq',0,'plaquetas|plaq'],
 ['Ur',1,'ureia|ur'],['Cr',1,'creatinina|cr'],['eTFG',1,'(?:taxa de filtracao glomerular(?: estimada)?|filtracao glomerular|etfg|egfr|tfg)'],
 ['Na',1,'sodio|na'],['K',1,'potassio|k'],['Cai',1,'calcio (?:ionizado|ionico)|cai|ica'],['Ca',1,'calcio(?: total)?|ca'],
 ['Mg',1,'magnesio|mg'],['P',1,'fosforo|fosfato|p'],['Cl',1,'cloreto|cloro|cl'],
 ['TGO',2,'aspartato aminotransferase|transaminase (?:glutamico oxalacetica|oxalacetica)|tgo|ast'],
 ['TGP',2,'alanina aminotransferase|transaminase (?:glutamico piruvica|piruvica)|tgp|alt'],
 ['FA',2,'fosfatase alcalina|fa'],['GGT',2,'gama[ -]glutamil[ -]?transferase|gamaglutamiltransferase|gama[ -]gt|ggt'],
 ['Bi',2,'bilirrubina indireta|bi'],['Bd',2,'bilirrubina direta|bd'],['Bt',2,'bilirrubina total|bt'],
 ['Pt',2,'proteinas? tota(?:l|is)|pt'],['Alb',2,'albumina|alb'],['INR',2,'inr|rni'],
 ['TP',3,'tempo de protrombina|tap|tp'],['TTPA',3,'tempo de tromboplastina parcial ativada|ttpa|tppa'],['Fib',3,'fibrinogenio|fib'],
 ['Glic',4,'glicose|glicemia|glic'],['HbA1c',4,'hemoglobina glicada|hba1c'],['Amilase',4,'amilase'],['Lipase',4,'lipase'],
 ['CK',4,'creatino(?:fosfo)?quinase|cpk|ck'],['DHL',4,'desidrogenase latica|lactato desidrogenase|dhl|ldh'],
 ['TSH',4,'tsh'],['T4L',4,'t4 livre|t4l'],['Ferritina',4,'ferritina'],['B12',4,'vitamina b12|b12'],
 ['PCR',5,'proteina c[ -]reativa|pcr'],['PCT',5,'procalcitonina|pct'],['VHS',5,'velocidade de hemossedimentacao|vhs'],
 ['Trop',5,'troponina(?: [it])?|trop'],['BNP',5,'bnp'],['NT-proBNP',5,'nt-probnp'],['D-dim',5,'d[ -]dimero|d-dim'],
 ['pH',6,'ph'],['pCO2',6,'pco2'],['pO2',6,'po2'],['BIC',6,'bicarbonato|hco3(?:-)?|bic'],['BE',6,'excesso de bases?|base excess|be'],['SatO2',6,'saturacao de o2|sato2|so2'],['Lac',5,'lactato|acido latico|lac'],
];
export function normalizeNumber(raw, count=false) {
 let s=raw.replace(/\s/g,'').replace(/[−–]/g,'-');
 if (s.includes(',')) s=s.replace(/\./g,'').replace(',','.');
 else if (count && /^[-+<>≤≥]*\d{1,3}(?:\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
 return s;
}

export const summarize = createParser(rows, normalizeNumber, GROUPS);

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
