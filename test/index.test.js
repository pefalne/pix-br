'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { gerarPix, lerPix, inspecionarPix, tipoChave, crc16 } = require('../index.js');

const OFICIAL = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

test('reproduz o exemplo do Manual do BR Code (Banco Central)', () => {
  assert.equal(crc16(OFICIAL.slice(0, -4)), '1D3D');
  assert.equal(gerarPix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' }), OFICIAL);
});

test('valor, txid, descrição e uso único', () => {
  const p = gerarPix({ chave: 'pix@exemplo.com', nome: 'João da Silva', cidade: 'São Paulo', valor: 10.5, txid: 'PED123', descricao: 'Pedido 123', unico: true });
  const l = lerPix(p);
  assert.equal(l.valido, true);
  assert.equal(l.valor, 10.5);
  assert.equal(l.txid, 'PED123');
  assert.equal(l.descricao, 'Pedido 123');
  assert.equal(l.nome, 'Joao da Silva');
  assert.equal(l.cidade, 'Sao Paulo');
  assert.equal(l.unico, true);
  assert.match(p, /540510\.50/);
});

test('lerPix detecta CRC errado', () => {
  const quebrado = OFICIAL.slice(0, -4) + '0000';
  assert.equal(lerPix(quebrado).valido, false);
  assert.equal(lerPix(OFICIAL).valido, true);
});

test('tipos de chave', () => {
  assert.equal(tipoChave('+5581999991234'), 'telefone');
  assert.equal(tipoChave('pix@exemplo.com'), 'email');
  assert.equal(tipoChave('52998224725'), 'cpf');
  assert.equal(tipoChave('11222333000181'), 'cnpj');
  assert.equal(tipoChave('123e4567-e12b-12d1-a456-426655440000'), 'aleatoria');
  assert.equal(tipoChave('(81) 99999-1234'), null);
});

test('erros claros', () => {
  assert.throws(() => gerarPix({ chave: '81999991234x', nome: 'A', cidade: 'B' }), /Chave Pix inválida/);
  assert.throws(() => gerarPix({ chave: 'pix@exemplo.com', cidade: 'B' }), /nome/);
  assert.throws(() => gerarPix({ chave: 'pix@exemplo.com', nome: 'A', cidade: 'B', valor: -1 }), /Valor/);
  assert.throws(() => gerarPix({ chave: 'pix@exemplo.com', nome: 'A', cidade: 'B', txid: 'com espaço' }), /txid/);
});

test('limites do padrão: valor até 13 caracteres, chave só ASCII, valor arredondado > 0', () => {
  assert.throws(() => gerarPix({ chave: 'pix@exemplo.com', nome: 'A', cidade: 'B', valor: 1e13 }), /Valor/);
  assert.ok(gerarPix({ chave: 'pix@exemplo.com', nome: 'A', cidade: 'B', valor: 9999999999.99 }));
  assert.throws(() => gerarPix({ chave: 'joão@exemplo.com', nome: 'A', cidade: 'B' }), /Chave/);
  assert.throws(() => gerarPix({ chave: 'pix@exemplo.com', nome: 'A', cidade: 'B', valor: 0.004 }), /Valor/);
});

test('e-mail com dois @ não é chave válida', () => {
  assert.equal(tipoChave('a@b@c.com'), null);
  assert.equal(tipoChave('pix@exemplo.com'), 'email');
});

test('inspecionarPix: exemplo oficial sem problemas', () => {
  const r = inspecionarPix(OFICIAL);
  assert.equal(r.valido, true);
  assert.equal(r.tipo, 'estatico');
  assert.deepEqual(r.problemas, []);
  assert.equal(r.crcCalculado, '1D3D');
  assert.deepEqual(r.campos.map((c) => c.id), ['00', '26', '52', '53', '58', '59', '60', '62', '63']);
  const conta = r.campos.find((c) => c.id === '26');
  assert.equal(conta.filhos[1].nome, 'Chave Pix');
  assert.equal(conta.filhos[1].tipoChave, 'aleatoria');
});

test('inspecionarPix: tudo o que gerarPix produz é válido', () => {
  const p = gerarPix({ chave: '+5581999991234', nome: 'Maria', cidade: 'Caruaru', valor: 1234.5, txid: 'A1', descricao: 'Feira', unico: true });
  assert.deepEqual(inspecionarPix(p).problemas, []);
});

// refaz o CRC para testar só o problema de interesse
const comCrc = (semCrc) => semCrc + crc16(semCrc);
const montar = (pedacos) => comCrc(pedacos.join('') + '6304');

test('inspecionarPix: aponta cada erro comum', () => {
  const c26 = '26580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000';
  const base = ['000201', c26, '52040000', '5303986', '5802BR', '5913Fulano de Tal', '6008BRASILIA', '62070503***'];
  const com = (troca) => montar(base.map((x) => troca[x.slice(0, 2)] ?? x));
  const tem = (r, trecho) => assert.ok(r.problemas.some((x) => x.includes(trecho)), `${trecho} em ${JSON.stringify(r.problemas)}`);

  tem(inspecionarPix(OFICIAL.slice(0, -4) + 'ABCD'), 'CRC não confere');
  tem(inspecionarPix(com({ 53: '5303840' })), 'moeda');
  tem(inspecionarPix(com({ 54: undefined }).replace('5802BR', '540510,505802BR')), 'CRC'); // vírgula sem refazer CRC
  tem(inspecionarPix(montar([...base.slice(0, 4), '540510,50', ...base.slice(4)])), 'sem vírgula');
  tem(inspecionarPix(montar([...base.slice(0, 4), '54040.00', ...base.slice(4)])), 'maior que zero');
  tem(inspecionarPix(com({ 58: '5802US' })), 'país');
  tem(inspecionarPix(com({ 59: '5930' + 'A'.repeat(30) })), 'máximo é 25');
  tem(inspecionarPix(com({ 60: '6016' + 'B'.repeat(16) })), 'máximo é 15');
  tem(inspecionarPix(com({ 62: '62080504PED-' })), 'txid');
  tem(inspecionarPix(com({ 26: '26320014br.gov.bcb.pix01108199999123' })), 'Telefone precisa de +55');
  tem(inspecionarPix(com({ 26: '26270014BR.GOV.BCB.PIXX0105a@b.c' }).replace('0014BR.GOV.BCB.PIXX', '0015BR.GOV.BCB.PIXX')), 'campo 26');
  tem(inspecionarPix(montar(base.slice(1))), 'começar com o campo 00');
  tem(inspecionarPix(OFICIAL.replace('Fulano', 'Fulanó')), 'fora do padrão');
  tem(inspecionarPix(OFICIAL.slice(0, 60)), 'cortado');
});

test('inspecionarPix: Pix dinâmico (URL no 26.25)', () => {
  const c26 = '26' + '42' + '0014br.gov.bcb.pix' + '2520qr.exemplo.com/abc12';
  const p = montar(['000201', '010212', c26, '52040000', '5303986', '5802BR', '5905Loja1', '6006Recife', '62070503***']);
  const r = inspecionarPix(p);
  assert.equal(r.tipo, 'dinamico');
  assert.deepEqual(r.problemas, []);
  const comHttps = montar(['000201', '26' + '50' + '0014br.gov.bcb.pix' + '2528https://qr.exemplo.com/abc12', '52040000', '5303986', '5802BR', '5905Loja1', '6006Recife', '62070503***']);
  assert.ok(inspecionarPix(comHttps).problemas.some((x) => x.includes('https')));
});

test('inspecionarPix nunca lança erro', () => {
  for (const ruim of [null, undefined, '', 'x', '0002', '00020126', 12345, '6304ABCD']) {
    assert.doesNotThrow(() => inspecionarPix(ruim));
    assert.equal(inspecionarPix(ruim).valido, false);
  }
});
