// Testes da lógica da tela que não depende do navegador: o link de
// compartilhamento e a ordem das faixas do resultado.
// Rodar com: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { montarLink, lerLink, montarRanking, textoCompartilhar } = require('../logica.js');

const ONIX = { marca: 'CHEVROLET', modelo: 'ONIX', versao: 'PREMIER' };
const DOLPHIN = { marca: 'BYD', modelo: 'DOLPHIN MINI', versao: 'GS EV' };
const KING = { marca: 'BYD', modelo: 'KING', versao: 'GS DM' };
const BASE = 'https://autocusto-podevcast.vercel.app/';

const busca = link => new URL(link).search;

// ── Link de compartilhamento ───────────────────────────────────────────────

test('o link leva os dois carros e os km por dia, e volta igual', () => {
  const link = montarLink(BASE, { veiculos: [ONIX, DOLPHIN], kmDia: 40, idioma: 'pt' });
  assert.ok(link.startsWith(BASE + '?'));
  assert.deepEqual(lerLink(busca(link)), { veiculos: [ONIX, DOLPHIN], kmDia: 40, idioma: 'pt' });
});

test('o terceiro carro e o idioma inglês também vão no link', () => {
  const link = montarLink(BASE, { veiculos: [ONIX, DOLPHIN, KING], kmDia: 120, idioma: 'en' });
  assert.deepEqual(lerLink(busca(link)), { veiculos: [ONIX, DOLPHIN, KING], kmDia: 120, idioma: 'en' });
});

test('versão com parênteses, vírgula, sinal de mais e acento sobrevive ao link', () => {
  const esquisito = { marca: 'CITROËN', modelo: 'C3 AIRCROSS', versao: 'MT (1.0 - 12 V, M-6) PLUS+ & CIA' };
  const link = montarLink(BASE, { veiculos: [esquisito, DOLPHIN], kmDia: 20, idioma: 'pt' });
  assert.deepEqual(lerLink(busca(link)).veiculos[0], esquisito);
});

test('o link é montado sobre o endereço limpo, sem a busca e a âncora antigas', () => {
  const link = montarLink(BASE + '?m1=VELHO&km=5#resultado', { veiculos: [ONIX, DOLPHIN], kmDia: 40, idioma: 'pt' });
  assert.equal(new URL(link).hash, '');
  assert.equal(lerLink(busca(link)).veiculos[0].marca, 'CHEVROLET');
});

test('endereço sem comparação não é um link de resultado', () => {
  assert.equal(lerLink(''), null);
  assert.equal(lerLink('?utm_source=linkedin'), null);
});

test('link com carro incompleto ou só um carro é ignorado', () => {
  assert.equal(lerLink('?m1=CHEVROLET&o1=ONIX&v1=PREMIER&km=40'), null);
  assert.equal(lerLink('?m1=CHEVROLET&o1=ONIX&m2=BYD&o2=KING&v2=GS+DM&km=40'), null);
});

test('terceiro carro incompleto fica de fora, os dois primeiros valem', () => {
  const lido = lerLink('?m1=CHEVROLET&o1=ONIX&v1=PREMIER&m2=BYD&o2=KING&v2=GS+DM&m3=VW&km=40');
  assert.equal(lido.veiculos.length, 2);
});

test('km fora de 1 a 1000, quebrado ou ausente invalida o link', () => {
  const carros = 'm1=CHEVROLET&o1=ONIX&v1=PREMIER&m2=BYD&o2=KING&v2=GS+DM';
  for (const km of ['0', '1001', '-5', 'abc', '12.5', '']) {
    assert.equal(lerLink(`?${carros}&km=${km}`), null, `km=${km}`);
  }
  assert.equal(lerLink(`?${carros}`), null);
});

test('idioma desconhecido cai no português', () => {
  const lido = lerLink('?m1=CHEVROLET&o1=ONIX&v1=PREMIER&m2=BYD&o2=KING&v2=GS+DM&km=40&l=xx');
  assert.equal(lido.idioma, 'pt');
});

test('texto gigante no link é recusado em vez de ir para a tela', () => {
  const lixo = 'X'.repeat(500);
  assert.equal(lerLink(`?m1=${lixo}&o1=ONIX&v1=PREMIER&m2=BYD&o2=KING&v2=GS+DM&km=40`), null);
});

// ── Ordem e tamanho das faixas ─────────────────────────────────────────────

function veiculo(nome, tipo, cenarios, recomendado) {
  return { nome, tipo, cenarios, cenario_recomendado: recomendado || cenarios[0].nome };
}
const cen = (nome, custo_mes) => ({ nome, custo_mes, custo_ano: Math.round(custo_mes * 1200) / 100, custo_km: custo_mes / 1217 });

const COMPARATIVO = {
  parametros: { km_dia: 40, km_mes: 1217, km_ano: 14600 },
  veiculos: [
    veiculo('CHEVROLET ONIX PREMIER', 'ICE', [cen('Etanol', 580.43), cen('Gasolina', 607.86)], 'Etanol'),
    veiculo('BYD DOLPHIN MINI GS EV', 'BEV', [cen('Elétrico', 196.57)]),
  ],
};

test('as faixas saem do carro mais barato para o mais caro', () => {
  const r = montarRanking(COMPARATIVO);
  assert.deepEqual(r.linhas.map(l => l.nome), ['BYD DOLPHIN MINI GS EV', 'CHEVROLET ONIX PREMIER']);
  assert.deepEqual(r.linhas.map(l => l.letra), ['B', 'A']);
});

test('a faixa do mais caro ocupa 100% e a dos outros é proporcional ao custo', () => {
  const r = montarRanking(COMPARATIVO);
  assert.equal(r.linhas[1].largura, 100);
  assert.equal(r.linhas[0].largura, 33.9); // 196,57 / 580,43
});

test('o mais barato é marcado, e cada outro mostra quanto custa a mais', () => {
  const r = montarRanking(COMPARATIVO);
  assert.equal(r.linhas[0].maisEconomico, true);
  assert.equal(r.linhas[0].diferencaMes, 0);
  assert.equal(r.linhas[1].maisEconomico, false);
  assert.equal(r.linhas[1].diferencaMes, 383.86);
  assert.equal(r.economiaAno, 4606.32); // 6965,16 - 2358,84
  assert.equal(r.vencedor, 'BYD DOLPHIN MINI GS EV');
});

test('vale o cenário recomendado, e os demais ficam como alternativas', () => {
  const r = montarRanking(COMPARATIVO);
  const onix = r.linhas[1];
  assert.equal(onix.cenario.nome, 'Etanol');
  assert.deepEqual(onix.outros.map(o => o.nome), ['Gasolina']);
});

test('cenário recomendado que não existe na lista cai no primeiro', () => {
  const c = { parametros: {}, veiculos: [
    veiculo('A', 'ICE', [cen('Gasolina', 500)], 'Etanol'),
    veiculo('B', 'ICE', [cen('Gasolina', 400)]),
  ] };
  assert.equal(montarRanking(c).linhas[1].cenario.nome, 'Gasolina');
});

test('três carros ganham três faixas, na ordem do custo', () => {
  const c = { parametros: {}, veiculos: [
    veiculo('CARO', 'ICE', [cen('Diesel', 2126.65)]),
    veiculo('BARATO', 'BEV', [cen('Elétrico', 866.88)]),
    veiculo('MEIO', 'PHEV', [cen('Recarga diária', 1176.56)]),
  ] };
  const r = montarRanking(c);
  assert.deepEqual(r.linhas.map(l => l.nome), ['BARATO', 'MEIO', 'CARO']);
  assert.deepEqual(r.linhas.map(l => l.posicao), [0, 1, 2]);
});

test('custos iguais: ninguém é o mais econômico e as faixas têm o mesmo tamanho', () => {
  const c = { parametros: {}, veiculos: [
    veiculo('UM', 'ICE', [cen('Gasolina', 500)]),
    veiculo('OUTRO', 'ICE', [cen('Gasolina', 500)]),
  ] };
  const r = montarRanking(c);
  assert.deepEqual(r.linhas.map(l => l.nome), ['UM', 'OUTRO']); // mantém a ordem da tela
  assert.deepEqual(r.linhas.map(l => l.maisEconomico), [false, false]);
  assert.deepEqual(r.linhas.map(l => l.largura), [100, 100]);
  assert.equal(r.economiaAno, 0);
  assert.equal(r.vencedor, null);
});

// ── Texto que acompanha o link ─────────────────────────────────────────────

test('o texto do compartilhamento diz os carros, os km e a diferença por mês', () => {
  const texto = textoCompartilhar(COMPARATIVO, 'pt');
  assert.equal(texto,
    'BYD DOLPHIN MINI GS EV x CHEVROLET ONIX PREMIER, rodando 40 km por dia: ' +
    'R$ 383,86 a menos por mês com o BYD DOLPHIN MINI GS EV.');
});

test('o texto sai em inglês quando a tela está em inglês', () => {
  const texto = textoCompartilhar(COMPARATIVO, 'en');
  assert.equal(texto,
    'BYD DOLPHIN MINI GS EV vs CHEVROLET ONIX PREMIER, driving 40 km a day: ' +
    'R$ 383.86 less per month with the BYD DOLPHIN MINI GS EV.');
});

test('com custos iguais o texto não inventa diferença', () => {
  const c = { parametros: { km_dia: 20 }, veiculos: [
    veiculo('UM', 'ICE', [cen('Gasolina', 500)]),
    veiculo('OUTRO', 'ICE', [cen('Gasolina', 500)]),
  ] };
  assert.equal(textoCompartilhar(c, 'pt'), 'UM x OUTRO, rodando 20 km por dia: o custo por mês é o mesmo.');
});

test('nenhum texto de compartilhamento usa travessão', () => {
  for (const idioma of ['pt', 'en']) {
    assert.ok(!/[\u2013\u2014]/.test(textoCompartilhar(COMPARATIVO, idioma)));
  }
});
