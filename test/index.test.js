'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { gerarPix, lerPix, tipoChave, crc16 } = require('../index.js');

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
