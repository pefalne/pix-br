# pix-br

Gera e lê o **Pix copia e cola** (BR Code estático), seguindo o Manual do BR Code do Banco Central. Sem dependências.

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
| `tipoChave(chave)` | `cpf`, `cnpj`, `email`, `telefone`, `aleatoria` ou `null` |
| `crc16(texto)` | CRC16-CCITT usado no BR Code |

## Limites

- Só Pix **estático**. O Pix dinâmico (com URL do banco) exige integração com a API do PSP.
- Telefone precisa vir no formato `+55` + DDD + número. Sem o `+55`, 11 dígitos são lidos como CPF.

## Testes

```
npm test
```

## Licença

MIT
