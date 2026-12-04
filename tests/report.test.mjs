import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../engine.mjs';
import {REPORT_SAMPLE,REPORT_EXPECTED} from '../examples/report.mjs';

test('laudo fictício completo: saída compacta com data no rodapé, hemograma e gasometria',()=>{
 const r=summarize(REPORT_SAMPLE);
 assert.equal(r.text,REPORT_EXPECTED);assert.equal(r.collections,1);assert.equal(r.count,33);
 assert.deepEqual(r.issues,[]);assert.equal(r.historyOmitted,true);
 assert.ok(r.records.filter(x=>!x.excluded).every(x=>x.collection==='2026-09-18 06:15'));
});
test('rodapé associa cada bloco à sua coleta, mesmo quando os dias estão fora de ordem',()=>{
 const r=summarize('CREATININA INTERVALO DE REFERÊNCIA\nMATERIAL: SORO\nMÉTODO: COLORIMÉTRICO\nRESULTADO: 0.90 mg/dL De: 0.7 até 1.2 mg/dL\nColetado em(08/09/2026 07:00) Liberado em(09/09/2026 09:00)\n1/12\nCREATININA INTERVALO DE REFERÊNCIA\nMATERIAL: SORO\nRESULTADO: 0.80 mg/dL De: 0.7 até 1.2 mg/dL\nColetado em(07/09/2026 06:00) Liberado em(09/09/2026 09:00)\n2/12');
 assert.equal(r.text,'08/09: Cr 0.90\n07/09: Cr 0.80');assert.deepEqual(r.issues,[]);
});
test('duas coletas no mesmo dia usam horário de coleta e não horário de liberação',()=>{
 const r=summarize('SÓDIO INTERVALO DE REFERÊNCIA\nRESULTADO: 139 mmol/L\nColetado em(08/09/2026 06:00) Liberado em(08/09/2026 20:00)\nSÓDIO INTERVALO DE REFERÊNCIA\nRESULTADO: 140 mmol/L\nColetado em(08/09/2026 15:00) Liberado em(08/09/2026 21:00)');
 assert.equal(r.text,'08/09 15:00: Na 140\n08/09 06:00: Na 139');
});
test('valores separados por unidades: TP e INR não se misturam com o normal do dia',()=>{
 const r=summarize('TEMPO DE PROTROMBINA INTERVALO DE REFERÊNCIA\nMATERIAL: Plasma\nTEMPO DE PROTROMBINA: De: 9.4 até 12.5 segundos\nINR: De: 0.8 até 1.2\n13.2 segundos\n1.15\nNORMAL DO DIA: 11.5 segundos\nColetado em(08/09/2026 06:00)');
 assert.equal(r.text,'08/09: INR 1.15 | TP 13.2');assert.deepEqual(r.issues,[]);
});
test('resultado ausente não recebe um limite de referência nem número de fórmula',()=>{
 const r=summarize('CREATININA INTERVALO DE REFERÊNCIA\nRESULTADO: pendente\nTFG - TAXA DE FILTRAÇÃO GLOMERULAR.: Acima de 60 mL/min/1.73m2\nNotas:\nEquação utilizada:\nCKD-EPI: TFG = 142 × min(creatinina/k,1)\nColetado em(08/09/2026 06:00)');
 assert.equal(r.text,'');assert.ok(r.issues.some(x=>x.message.startsWith('eTFG:')));
});
test('não associa automaticamente dois resultados deslocados com a mesma unidade',()=>{
 const r=summarize('GASOMETRIA VENOSA INTERVALO DE REFERÊNCIA\nPCO2: De: 41 até 55 mmHg\nPO2: De: 30 até 50 mmHg\n43 mmHg\n44 mmHg\nColetado em(08/09/2026 06:00)');
 assert.equal(r.text,'');assert.ok(r.issues.some(x=>x.message.includes('mais de uma associação')));
});
test('auditoria preserva título, resultado e rodapé que forneceu a data',()=>{
 const r=summarize('UREIA INTERVALO DE REFERÊNCIA\nMATERIAL: SORO\nMÉTODO: QUÍMICA SECA\nRESULTADO: 34.0 mg/dL De: 19 até 43\nColetado em(08/09/2026 06:00)');
 assert.equal(r.text,'08/09: Ur 34.0');assert.match(r.records[0].source,/UREIA.*\nRESULTADO: 34.0.*\nColetado/s);
});
test('cálcio sérico e cálcio da gasometria podem coexistir sem escolher um deles',()=>{
 const r=summarize('08/09\nCálcio ionizado 1.20\nGasometria venosa\nCálcio ionizado 1.15\npH 7.35');
 assert.equal(r.text,'08/09: Cai 1.20 | GasoV: pH 7.35 Cai 1.15');
});
test('coleta antes dos resultados preserva o título e a identificação do material',()=>{
 const r=summarize('CREATININA INTERVALO DE REFERÊNCIA\nColetado em(08/09/2026 06:00)\nMATERIAL: SORO\nRESULTADO: 0.91 mg/dL\nGasometria\nMATERIAL: SANGUE ARTERIAL\npH: 7.40');
 assert.equal(r.text,'08/09: Cr 0.91 | GasoA: pH 7.40');assert.deepEqual(r.issues,[]);
});
test('cálcios de gasometrias de tipos distintos permanecem identificados',()=>{
 const r=summarize('08/09\nGasometria venosa\nCálcio ionizado 1.15\npH 7.35\nGasometria arterial\nCálcio ionizado 1.20\npH 7.40');
 assert.equal(r.text,'08/09: GasoV: pH 7.35 Cai 1.15 | GasoA: pH 7.40 Cai 1.20');
});
