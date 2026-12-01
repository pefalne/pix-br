# pix-br

Gera e lê o **Pix copia e cola** (BR Code estático), seguindo o Manual do BR Code do Banco Central. Sem dependências.

[![CI](https://img.shields.io/github/actions/workflow/status/pefalne/pix-br/ci.yml?branch=main&label=CI)](https://github.com/pefalne/pix-br/actions/workflows/ci.yml) [![CodeQL](https://img.shields.io/github/actions/workflow/status/pefalne/pix-br/codeql.yml?branch=main&label=CodeQL)](https://github.com/pefalne/pix-br/actions/workflows/codeql.yml) [![Versão](https://img.shields.io/github/v/release/pefalne/pix-br?label=vers%C3%A3o&color=FFD60A)](https://github.com/pefalne/pix-br/releases) ![Dependências](https://img.shields.io/badge/depend%C3%AAncias-0-brightgreen) [![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

![inspecionarPix explicando por que o banco recusou um Pix](docs/inspecionar.png)

O teste principal reproduz caractere por caractere o exemplo oficial do manual (CRC `1D3D`).

## Instalação

O pacote está no GitHub Packages. No `.npmrc` do projeto:

```
@pefalne:registry=https://npm.pkg.github.com
```

```
npm install @pefalne/pix-br
```

## Uso

```js
const { gerarPix, lerPix } = require('@pefalne/pix-br');

const copiaECola = gerarPix({
  chave: 'pix@exemplo.com',   // CPF/CNPJ só números, e-mail, +55DDDNÚMERO ou chave aleatória
  nome: 'João da Silva',      // até 25 caracteres (acentos são removidos)
  cidade: 'Recife',           // até 15 caracteres
  valor: 49.9,                // opcional
  txid: 'PEDIDO123',          // opcional, só letras e números
  descricao: 'Pedido 123',    // opcional
});

lerPix(copiaECola);
// { valido: true, chave: 'pix@exemplo.com', valor: 49.9, nome: 'Joao da Silva', ... }
```

Para virar QR Code, passe o texto para qualquer gerador de QR (por exemplo o pacote `qrcode`).

## Funções

| Função | O que faz |
|---|---|
| `gerarPix(opcoes)` | Monta o texto do Pix copia e cola, com o CRC no final (valor de 0,01 até 9.999.999.999,99) |
| `lerPix(texto)` | Separa os campos e confere o CRC |
| `inspecionarPix(texto)` | Explica cada campo e lista todos os problemas, sem lançar erro |
| `tipoChave(chave)` | `cpf`, `cnpj`, `email`, `telefone`, `aleatoria` ou `null` |
| `crc16(texto)` | CRC16-CCITT usado no BR Code |

## Limites

- Só Pix **estático**. O Pix dinâmico (com URL do banco) exige integração com a API do PSP.
- Telefone precisa vir no formato `+55` + DDD + número. Sem o `+55`, 11 dígitos são lidos como CPF.

## Inspecionar um Pix que o banco recusa

`inspecionarPix` explica o código campo a campo e lista **todos** os problemas, em português, sem lançar erro:

```js
const { inspecionarPix } = require('@pefalne/pix-br');

const r = inspecionarPix(codigoQueOBancoRecusou);
r.valido;     // false
r.problemas;  // [ 'CRC não confere: o código diz 1D3D, o certo é 1725. Algum caractere foi alterado depois de gerar.',
              //   'Tem 1 caractere(s) fora do padrão (ex.: "ó"). Acentos e emojis mudam o tamanho dos campos e o banco recusa.' ]
r.campos;     // [{ id: '59', nome: 'Nome do recebedor', tamanho: 13, valor: 'Fulano de Tal', posicao: 90 }, ...]
```

O que ele confere: começo `000201`, CRC no fim e correto, moeda 986, país BR, valor com ponto e até 2 casas, nome até 25 e cidade até 15 caracteres, txid (letras e números ou `***`), formato da chave (avisa quando falta o +55 do telefone), URL do Pix dinâmico sem `https://`, acentos, campos repetidos e código cortado.

## Testes

```
npm test
```

## Licença

MIT
