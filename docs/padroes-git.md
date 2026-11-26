# Padrões de Git e contribuição

Este documento define o fluxo recomendado para as próximas contribuições do projeto. O histórico existente contém mensagens descritivas em português e não segue Conventional Commits de forma uniforme; estas regras não alteram nem reescrevem commits anteriores.

## Branches

- `main`: versão integrada e revisada, apta para demonstração.
- `feat/<assunto-curto>`: funcionalidade.
- `fix/<assunto-curto>`: correção.
- `docs/<assunto-curto>`: documentação.
- `test/<assunto-curto>`: testes sem mudança funcional.
- `chore/<assunto-curto>`: manutenção de dependências ou ferramentas.

Use nomes curtos em minúsculas, separados por hífen, por exemplo `feat/qr-setores` ou `docs/requisitos`. Crie a branch a partir de `main` atualizada. Evite desenvolver diretamente em `main`.

## Commits

Adote Conventional Commits com assunto em português, verbo no imperativo e escopo opcional:

```text
tipo(escopo): descrição curta
```

Tipos usados no projeto:

- `feat`: funcionalidade nova.
- `fix`: correção.
- `docs`: documentação.
- `test`: inclusão ou ajuste de testes.
- `refactor`: reorganização sem mudança de comportamento pretendida.
- `chore`: manutenção, dependências ou configuração.

Exemplos:

```text
feat(ouvidoria): registrar tentativa de contato
fix(pesquisa): validar horário do atendimento
docs(api): adicionar guia de testes Swagger
test(nps): cobrir limites das faixas
```

Faça commits pequenos e coerentes. Não inclua `.env`, credenciais, certificados privados, arquivos de build ou dados de pacientes. Revise `git status` e `git diff` antes de confirmar.

## Pull Requests e revisão

1. Atualize a branch com `main` e execute os testes compatíveis com a mudança.
2. Abra um Pull Request com resumo, motivação, requisitos relacionados, validações executadas e limitações conhecidas. Inclua imagens quando mudar interface.
3. A outra pessoa da dupla revisa comportamento, segurança, escopo por perfil, migrações, documentação e testes. A pessoa autora deve corrigir ou responder aos comentários.
4. Integre somente depois da revisão e das verificações passarem. Para mudanças urgentes demonstradas sem PR, registre a revisão posterior e a justificativa.
5. Não faça push, merge ou publicação de alterações sem a ação correspondente ser solicitada/realizada pela equipe responsável.

## Checklist de contribuição

- [ ] A branch segue a convenção.
- [ ] Os commits descrevem mudanças específicas.
- [ ] Nenhum segredo ou dado identificável foi incluído.
- [ ] Requisitos e documentação relacionados foram atualizados.
- [ ] Testes executados e resultados estão descritos sem exagerar o que foi coberto.
- [ ] Outro integrante revisou o diff e aprovou o Pull Request.

## Participação da dupla

Para evidenciar contribuições individuais, cada pessoa deve usar sua própria conta Git, registrar trabalho em commits autorais e participar de revisões de PR. O quadro Trello organiza tarefas e não substitui o histórico de contribuições no Git. A distribuição de tarefas e revisões deve ser equilibrada e verdadeira; este documento não declara uma divisão que não possa ser comprovada no histórico.

