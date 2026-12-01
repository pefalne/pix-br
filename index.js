'use strict';

// BR Code do Pix (EMV QRCPS-MPM), conforme o Manual do BR Code do Banco Central.

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const limpar = (s, max) => semAcento(s).replace(/[^\x20-\x7E]/g, '').trim().slice(0, max);

function campo(id, valor) {
  const v = String(valor);
  if (v.length > 99) throw new Error(`Campo ${id} passou de 99 caracteres`);
  return id + String(v.length).padStart(2, '0') + v;
}

// CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF)
function crc16(texto) {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tipoChave(chave) {
  const c = String(chave ?? '').trim();
  if (/^\+55\d{10,11}$/.test(c)) return 'telefone';
  if (/^[\x21-\x3F\x41-\x7E]+@[\x21-\x3F\x41-\x7E]+\.[\x21-\x3F\x41-\x7E]+$/.test(c)) return 'email'; // ASCII, um @ só
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return 'aleatoria';
  if (/^\d{11}$/.test(c)) return 'cpf';
  if (/^[0-9A-Z]{12}\d{2}$/.test(c)) return 'cnpj';
  return null;
}

/**
 * Gera o Pix copia e cola (estático).
 * @param {object} o
 * @param {string} o.chave     CPF/CNPJ só com números, e-mail, telefone (+55DDDNÚMERO) ou chave aleatória
 * @param {string} o.nome      nome do recebedor (até 25 caracteres)
 * @param {string} o.cidade    cidade do recebedor (até 15 caracteres)
 * @param {number} [o.valor]   valor em reais; sem valor, quem paga digita
 * @param {string} [o.txid]    identificador (até 25 letras/números); padrão "***"
 * @param {string} [o.descricao] mensagem para quem paga
 * @param {boolean} [o.unico]  true = o QR vale para um pagamento só
 */
function gerarPix({ chave, nome, cidade, valor, txid, descricao, unico } = {}) {
  if (!tipoChave(chave)) throw new Error('Chave Pix inválida (telefone precisa estar no formato +55DDDNÚMERO)');
  const n = limpar(nome, 25);
  const c = limpar(cidade, 15);
  if (!n) throw new Error('Informe o nome do recebedor');
  if (!c) throw new Error('Informe a cidade do recebedor');

  let conta = campo('00', 'br.gov.bcb.pix') + campo('01', String(chave).trim());
  if (descricao) conta += campo('02', limpar(descricao, 72));

  let tx = txid == null || txid === '' ? '***' : String(txid);
  if (tx !== '***' && !/^[A-Za-z0-9]{1,25}$/.test(tx)) throw new Error('txid aceita só letras e números, até 25');

  let payload = campo('00', '01');
  if (unico) payload += campo('01', '12');
  payload += campo('26', conta) + campo('52', '0000') + campo('53', '986');
  if (valor != null) {
    const v = Number(valor);
    const texto = Number.isFinite(v) ? v.toFixed(2) : '';
    // Campo 54: até 13 caracteres e maior que zero depois de arredondar para centavos.
    if (!texto || Number(texto) <= 0 || texto.length > 13) throw new Error('Valor inválido (de 0,01 até 9.999.999.999,99)');
    payload += campo('54', texto);
  }
  payload += campo('58', 'BR') + campo('59', n) + campo('60', c) + campo('62', campo('05', tx));
  payload += '6304';
  return payload + crc16(payload);
}

function lerCampos(texto) {
  const out = {};
  let i = 0;
  while (i < texto.length) {
    const id = texto.slice(i, i + 2);
    const len = Number(texto.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len)) throw new Error('Formato inválido');
    out[id] = texto.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

/** Lê um Pix copia e cola e confere o código de verificação (CRC). */
function lerPix(payload) {
  const p = String(payload ?? '').trim();
  if (!/6304[0-9A-F]{4}$/i.test(p)) return { valido: false, erro: 'Sem CRC no final' };
  const crcOk = crc16(p.slice(0, -4)) === p.slice(-4).toUpperCase();
  let f;
  try { f = lerCampos(p); } catch (e) { return { valido: false, erro: e.message }; }
  const conta = f['26'] ? lerCampos(f['26']) : {};
  const extra = f['62'] ? lerCampos(f['62']) : {};
  return {
    valido: crcOk && conta['00']?.toLowerCase() === 'br.gov.bcb.pix',
    crcOk,
    chave: conta['01'] ?? null,
    descricao: conta['02'] ?? null,
    valor: f['54'] ? Number(f['54']) : null,
    nome: f['59'] ?? null,
    cidade: f['60'] ?? null,
    txid: extra['05'] ?? null,
    unico: f['01'] === '12',
  };
}

module.exports = { gerarPix, lerPix, tipoChave, crc16 };
