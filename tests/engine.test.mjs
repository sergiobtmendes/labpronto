import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,SAMPLE,normalizeNumber} from '../engine.mjs';

test('formato solicitado, grupos, milhares, decimais e gasometria por último',()=>{
 const r=summarize(SAMPLE);
 assert.equal(r.text.split('\n')[0],'25/08 08:30: Hb 12.3 Leuco 5010 N 2460 Plaq 243k | Ur 32 Cr 0.40 eTFG >90 Na 138 K 4.1 | TGO 22 TGP 18 | PCR 12 | GasoV: pH 7.38 BIC 31.4 Lac 1.3');
 assert.equal(r.collections,2);assert.equal(r.issues.length,0);
});
test('ordena coletas e preserva dois horários no mesmo dia',()=>{
 const r=summarize('Coleta: 01/12/2026 06:00\nHb 8\nColeta: 01/12/2026 18:00\nHb 9');
 assert.equal(r.text,'01/12 18:00: Hb 9\n01/12 06:00: Hb 8');
});
test('omite pendentes e referências; não cria exames vazios',()=>{
 const r=summarize('Data: 01/12/2026\nCreatinina: 0,40 mg/dL Referência: 0,5 - 1,2\nSódio: pendente\nPotássio: sem resultado');
 assert.equal(r.text,'01/12: Cr 0.40');assert.equal(r.count,1);
});
test('não converte percentual de neutrófilos em contagem absoluta',()=>{
 const r=summarize('01/12: Leuco 5000 N 49% Plaq 200000');
 assert.equal(r.text,'01/12: Leuco 5000 Plaq 200k');assert.ok(r.issues.some(x=>x.message.includes('Percentual')));
});
test('valores conflitantes são excluídos em vez de escolhidos',()=>{
 const r=summarize('01/12\nHb 8\nHb 10\nNa 140');
 assert.equal(r.text,'01/12: Na 140');assert.ok(r.issues.some(x=>x.message.includes('valores diferentes')));
});
test('normaliza contagens sem alterar creatinina decimal',()=>{
 assert.equal(normalizeNumber('5.010',true),'5010');assert.equal(normalizeNumber('1.234',false),'1.234');
 assert.equal(summarize('01/12: Cr 1.234 Plaq 243 x10^3/uL').text,'01/12: Plaq 243k | Cr 1.234');
});
test('data de liberação não substitui coleta; ano é preservado em virada de ano',()=>{
 const r=summarize('Coleta: 31/12/2025\nHb 8\nData de liberação: 01/01/2026\nCr 1\nColeta: 01/01/2026\nHb 9');
 assert.equal(r.text,'01/01/2026: Hb 9\n31/12/2025: Hb 8 | Cr 1');
});
test('data ausente e inválida não são inventadas',()=>{
 assert.match(summarize('Hb 12').text,/Sem data/);
 assert.equal(summarize('Coleta: 31/02/2026\nHb 12').text,'');
 assert.equal(summarize('Hb 12',{date:'2026-12-01'}).text,'01/12: Hb 12');
});
test('resultado na próxima linha; histórico e intervalos ficam fora',()=>{
 const r=summarize('Coleta: 01/12/2026\nHemoglobina\n12,3 g/dL\nCreatinina 0,5 - 1,2\nHb 10 Resultado anterior: 9');
 assert.equal(r.text,'01/12: Hb 12.3');assert.ok(r.ignored.length);
});
test('distingue cálcio ionizado e total; alias mais longo vence',()=>{
 const r=summarize('01/12: Cálcio ionizado 1,15 Cálcio total 9,2 Hemoglobina glicada 6,2');
 assert.equal(r.text,'01/12: Cai 1.15 Ca 9.2 | HbA1c 6.2');
});
test('múltiplas colunas sem identificação não viram resultado',()=>{
 const r=summarize('01/12\nHemoglobina 12 11 10\nTeste desconhecido 7');
 assert.equal(r.text,'');assert.ok(r.issues.length);assert.ok(r.ignored.length);
});
test('preserva sinais negativos e comparadores, sem confundir unidade mg com magnésio',()=>{
 const r=summarize('01/12\nCreatinina <0,4 mg/dL\nPCR >100 mg/L\nGasometria arterial\npH 7,2 BE -6,2 BIC 18,4');
 assert.equal(r.text,'01/12: Cr <0.4 | PCR >100 | GasoA: pH 7.2 BIC 18.4 BE -6.2');
});
test('cabeçalho de histórico bloqueia seus resultados até a próxima coleta',()=>{
 const r=summarize('Coleta: 01/12/2026\nHb 12\nResultados anteriores\nHb 10\nCr 2\nColeta: 02/12/2026\nHb 13');
 assert.equal(r.text,'02/12: Hb 13\n01/12: Hb 12');assert.equal(r.ignored.length,3);
});
