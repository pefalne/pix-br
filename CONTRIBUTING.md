# Como contribuir com o pix-br

Obrigado pelo interesse! Toda ajuda é bem-vinda: relato de erro, sugestão, teste novo, documentação ou código.

## Encontrou um erro?

Abra uma [issue](https://github.com/pefalne/pix-br/issues) com:

- o valor de entrada que deu problema (por exemplo `gerarPix({ chave: "pix@exemplo.com", nome: "A", cidade: "B" })`);
- o que o pacote retornou e o que você esperava;
- a versão do pacote e do Node.

Não coloque dados reais de pessoas (CPF, CNPJ, chave Pix de verdade). Use valores de teste.

## Quer sugerir algo?

Abra uma issue explicando o caso de uso. Se for uma regra oficial (Banco Central, Receita, calendário), mande o link da fonte.

## Fazendo um pull request

1. Faça um fork e crie uma branch a partir da `main`.
2. Faça a mudança e **inclua um teste** em `test/index.test.js` que falha sem a correção.
3. Rode os testes:

   ```
   npm test
   ```

4. Abra o pull request descrevendo o que mudou e por quê.

O pacote não tem dependências e deve continuar assim. Mantenha uma mudança por pull request.

## Licença

Ao contribuir, você concorda que sua contribuição será publicada sob a licença MIT do projeto.
