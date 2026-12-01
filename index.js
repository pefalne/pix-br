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

// ---------- Inspeção (diagnóstico campo a campo) ----------
const NOMES = {
  '00': 'Versão do payload', '01': 'Uso (11 = vários pagamentos, 12 = pagamento único)',
  '26': 'Conta Pix', '52': 'Categoria do comerciante (MCC)', '53': 'Moeda', '54': 'Valor',
  '58': 'País', '59': 'Nome do recebedor', '60': 'Cidade do recebedor', '61': 'CEP',
  '62': 'Dados adicionais', '63': 'CRC (código de verificação)', '80': 'Modelo livre',
};
const NOMES_26 = { '00': 'Identificador (GUI)', '01': 'Chave Pix', '02': 'Mensagem para quem paga', '25': 'URL do Pix dinâmico' };
const NOMES_62 = { '05': 'Identificador da transação (txid)' };

// Lê sem lançar erro: devolve campos e problemas com a posição.
function lerSeguro(texto, base, nomes, problemas, onde) {
  const campos = [];
  let i = 0;
  while (i < texto.length) {
    const id = texto.slice(i, i + 2);
    const tam = texto.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(tam)) {
      problemas.push(`${onde}: ID ou tamanho inválido na posição ${base + i + 1} ("${texto.slice(i, i + 4)}").`);
      break;
    }
    const n = Number(tam);
    const valor = texto.slice(i + 4, i + 4 + n);
    if (valor.length < n) {
      problemas.push(`${onde}: o campo ${id} diz ter ${n} caracteres, mas só restam ${valor.length} (código cortado?).`);
    }
    campos.push({ id, nome: nomes[id] || (Number(id) >= 80 ? 'Modelo livre' : 'Campo desconhecido'), tamanho: n, valor, posicao: base + i + 1 });
    i += 4 + n;
  }
  return campos;
}

/**
 * Explica um Pix copia e cola campo a campo e lista tudo o que está errado.
 * Não lança erro: devolve { valido, tipo, campos, problemas, crcInformado, crcCalculado }.
 */
function inspecionarPix(payload) {
  const p = String(payload ?? '').trim();
  const problemas = [];
  const fora = [...p].filter((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) > 0x7e);
  if (fora.length) {
    problemas.push(`Tem ${fora.length} caractere(s) fora do padrão (ex.: "${fora[0]}"). Acentos e emojis mudam o tamanho dos campos e o banco recusa.`);
  }
  if (p.length > 512) problemas.push(`O código tem ${p.length} caracteres; o limite do BR Code é 512.`);

  const campos = lerSeguro(p, 0, NOMES, problemas, 'Código');
  const pegar = (id) => campos.find((c) => c.id === id);
  const repetidos = [...new Set(campos.map((c) => c.id).filter((id, k, a) => a.indexOf(id) !== k))];
  if (repetidos.length) problemas.push(`Campo(s) repetido(s): ${repetidos.join(', ')}.`);

  // 00 e 63
  if (campos[0]?.id !== '00' || campos[0]?.valor !== '01') problemas.push('O código precisa começar com o campo 00 valendo "01" (000201).');
  const crc = pegar('63');
  let crcInformado = null;
  let crcCalculado = null;
  if (!crc) {
    problemas.push('Falta o campo 63 (CRC) no final.');
  } else {
    if (campos[campos.length - 1] !== crc) problemas.push('O campo 63 (CRC) precisa ser o último.');
    if (crc.tamanho !== 4) problemas.push(`O CRC precisa ter 4 caracteres (tem ${crc.tamanho}).`);
    crcInformado = crc.valor.toUpperCase();
    crcCalculado = crc16(p.slice(0, crc.posicao - 1 + 4));
    if (crcInformado !== crcCalculado) problemas.push(`CRC não confere: o código diz ${crcInformado}, o certo é ${crcCalculado}. Algum caractere foi alterado depois de gerar.`);
  }

  // 01
  const uso = pegar('01');
  if (uso && !['11', '12'].includes(uso.valor)) problemas.push(`Campo 01 deve ser "11" ou "12" (está "${uso.valor}").`);

  // 26 – conta Pix
  let tipo = null;
  const conta = pegar('26');
  if (!conta) {
    problemas.push('Falta o campo 26 (conta Pix).');
  } else {
    conta.filhos = lerSeguro(conta.valor, conta.posicao + 3, NOMES_26, problemas, 'Campo 26');
    const f = (id) => conta.filhos.find((c) => c.id === id);
    if (f('00')?.valor.toLowerCase() !== 'br.gov.bcb.pix') problemas.push('No campo 26, o identificador (00) precisa ser "br.gov.bcb.pix".');
    if (f('25')) {
      tipo = 'dinamico';
      if (/^https?:\/\//i.test(f('25').valor)) problemas.push('No Pix dinâmico, a URL (26.25) vai sem "https://".');
    } else if (f('01')) {
      tipo = 'estatico';
      const chave = f('01').valor;
      if (!tipoChave(chave)) {
        const dica = /^\d{10,11}$/.test(chave) && chave.length === 10 ? ' Telefone precisa de +55 na frente.' : '';
        problemas.push(`Chave Pix "${chave}" não está em nenhum formato aceito (CPF, CNPJ, e-mail, +55 telefone ou aleatória).${dica}`);
      }
      f('01').tipoChave = tipoChave(chave);
    } else {
      problemas.push('O campo 26 não tem chave (01) nem URL (25).');
    }
  }

  // 52, 53, 54, 58, 59, 60
  if (!pegar('52') || !/^\d{4}$/.test(pegar('52').valor)) problemas.push('Campo 52 (MCC) precisa ter 4 dígitos (normalmente "0000").');
  if (pegar('53')?.valor !== '986') problemas.push(`Campo 53 (moeda) precisa ser "986" (real)${pegar('53') ? `; está "${pegar('53').valor}"` : ''}.`);
  const valor = pegar('54');
  if (valor) {
    if (!/^\d+(\.\d{1,2})?$/.test(valor.valor)) problemas.push(`Valor "${valor.valor}" inválido: use ponto e até 2 casas (ex.: 10.50), sem vírgula.`);
    else if (Number(valor.valor) <= 0) problemas.push('O valor precisa ser maior que zero; para quem paga digitar, tire o campo 54.');
    if (valor.tamanho > 13) problemas.push('O valor passou de 13 caracteres.');
  }
  if (pegar('58')?.valor !== 'BR') problemas.push('Campo 58 (país) precisa ser "BR".');
  const nome = pegar('59');
  if (!nome || !nome.valor.trim()) problemas.push('Falta o nome do recebedor (59).');
  else if (nome.tamanho > 25) problemas.push(`Nome do recebedor tem ${nome.tamanho} caracteres; o máximo é 25.`);
  const cidade = pegar('60');
  if (!cidade || !cidade.valor.trim()) problemas.push('Falta a cidade do recebedor (60).');
  else if (cidade.tamanho > 15) problemas.push(`Cidade tem ${cidade.tamanho} caracteres; o máximo é 15.`);

  // 62 – txid
  const extra = pegar('62');
  if (!extra) {
    problemas.push('Falta o campo 62 com o txid (use "***" quando não houver).');
  } else {
    extra.filhos = lerSeguro(extra.valor, extra.posicao + 3, NOMES_62, problemas, 'Campo 62');
    const tx = extra.filhos.find((c) => c.id === '05');
    if (!tx) problemas.push('Falta o txid (62.05); use "***" quando não houver.');
    else if (tx.valor !== '***' && !/^[A-Za-z0-9]{1,25}$/.test(tx.valor)) problemas.push(`txid "${tx.valor}" inválido: só letras e números, até 25, ou "***".`);
  }

  return { valido: problemas.length === 0, tipo, campos, problemas, crcInformado, crcCalculado };
}

module.exports = { gerarPix, lerPix, inspecionarPix, tipoChave, crc16 };
