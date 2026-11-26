# Arquitetura do backend

**Sistema de avaliação e satisfação hospitalar da FHDOD**  
Autores no documento de origem: Stela Maruani Natus e Nicolas Cavallari.

> Conversão para Markdown do documento `Arquitetura do backend .pdf`, mantendo o conteúdo técnico e organizando títulos, listas e o diagrama para leitura no repositório. A figura original foi representada abaixo como diagrama Mermaid.

## Resumo

O Hospital NPS usa uma API Express organizada em camadas, executada como um único backend Node.js e conectada ao PostgreSQL gerenciado pelo Supabase. A aplicação reúne pesquisa pública, administração, indicadores e ouvidoria. Cada módulo usa as mesmas regras de funcionamento do servidor, com rotas, validação, serviços e acesso ao banco separados por responsabilidade.

Essa organização permite evoluir as regras de atendimento ou de pesquisa no código do backend sem espalhar mudanças pela interface e pelas rotas. As operações que precisam gravar dados juntos usam transações no PostgreSQL. Os indicadores usam snapshots para reduzir o trabalho repetido a cada consulta.

## Conteúdo

1. [Visão geral e fluxo de uma requisição](#visão-geral-e-fluxo-de-uma-requisição)
2. [Padrões de projeto e manutenibilidade](#padrões-de-projeto-e-manutenibilidade)
3. [Segurança da sessão e proteção de rotas](#segurança-da-sessão-e-proteção-de-rotas)
4. [Validação e proteção dos dados](#validação-e-proteção-dos-dados)
5. [Escalabilidade e plano de evolução](#escalabilidade-e-plano-de-evolução)
6. [Evidências e referências](#evidências-e-referências)

## Visão geral e fluxo de uma requisição

O frontend React envia requisições HTTP à API em `/api`. No ambiente de produção configurado no código, o Express também pode servir os arquivos compilados do frontend e entregar a página inicial para rotas da interface. Rotas desconhecidas sob `/api` recebem uma resposta de erro da API. O PostgreSQL é acessado pelo backend por meio do driver `pg`.

```mermaid
flowchart LR
  U[Paciente ou usuário administrativo] --> FE[Frontend React]
  FE -->|HTTP /api| APP[Express: app.js]
  APP --> RT[Rotas e middlewares]
  RT --> CT[Controllers]
  CT --> SV[Serviços e regras de domínio]
  SV --> RP[Repositories / SQL parametrizado]
  RP --> DB[(PostgreSQL gerenciado pelo Supabase)]
  JOB[Agendador de snapshots] --> SV
```

### Organização da aplicação

`app.js` monta a aplicação Express, registra os middlewares globais, rotas e tratamento de erros. `server.js` abre a porta HTTP, inicia o agendador quando há banco configurado e fecha o servidor, o agendador e o pool de conexões no desligamento.

Os módulos de pesquisa, autenticação, administração e indicadores compartilham o mesmo processo e banco. A organização por módulos dentro de uma implantação única caracteriza um monólito modular. A instalação e a operação ficam mais simples para a primeira unidade, e os módulos podem ser modificados de forma localizada.

### Exemplo de fluxo da pesquisa

Ao concluir uma avaliação, o navegador envia `POST /api/public/evaluations/:id/finish` com o token individual. O controller valida os dados enviados, e o serviço consulta a avaliação pelo ID e pelo hash do token. As regras do serviço decidem se a avaliação pode ser finalizada e se o feedback enviado deve gerar um atendimento.

O repositório executa as gravações no PostgreSQL. Se houver feedback válido, a conclusão e a criação do caso são executadas em uma transação. Caso uma etapa falhe, a transação desfaz as alterações. O controller devolve a resposta HTTP e o tratamento global padroniza os erros.

## Padrões de projeto e manutenibilidade

### Arquitetura em camadas

Rotas associam método e caminho HTTP a middlewares e controllers. Controllers recebem parâmetros, cabeçalhos e corpo, chamam a validação ou o serviço e montam a resposta. Serviços concentram decisões do domínio, como as regras de finalização da avaliação, o cálculo de indicadores e o fechamento de um atendimento.

Por exemplo, uma mudança na regra de encerramento da ouvidoria deve passar pelo serviço e pelas restrições correspondentes do banco. A rota pode continuar com o mesmo contrato HTTP. Essa separação ajuda a localizar a regra e a identificar os testes que precisam ser revistos.

### Repository e Mapper

O padrão Repository aparece nos módulos que encapsulam consultas com nomes de operações do domínio. O serviço chama uma função de busca, atualização ou gravação em vez de montar a consulta no controller. Um repositório pode receber a conexão da transação, permitindo que várias operações usem o mesmo cliente PostgreSQL.

O Mapper de usuário transforma o registro lido do banco em um objeto adequado à API. O retorno lista os campos que a interface pode usar e deixa o hash da senha e a versão interna do token fora do objeto público. Assim, a estrutura das tabelas pode evoluir com menor impacto no formato da resposta.

### Cadeia de middlewares e tratamento de erros

Os middlewares formam uma cadeia de responsabilidade. Cada etapa verifica uma condição e chama a próxima ou encerra o fluxo com um erro. A mesma checagem de sessão pode ser reutilizada nas rotas administrativas e no TV Wall. O tratamento central converte erros conhecidos em respostas HTTP previsíveis, o que reduz código repetido.

### Fábrica da aplicação e isolamento de testes

A função `createApp()` cria uma instância do Express. Separar a montagem da abertura da porta facilita iniciar a aplicação em testes sem disparar a rotina de produção do `server.js`. O backend também permite trocar o pool em testes e impede esse recurso em produção. Funções do domínio, como o cálculo de NPS, podem ser verificadas separadamente.

Os padrões estão organizados em módulos JavaScript. Eles expressam a separação de responsabilidades no código sem exigir uma hierarquia de classes ou um contêiner de dependências.

## Segurança da sessão e proteção de rotas

### Autenticação administrativa

O login consulta o cadastro no PostgreSQL e verifica a senha por Argon2id. A resposta pública para usuário inexistente, inativo ou senha incorreta segue o mesmo formato. Se as credenciais forem aceitas, a API assina um JWT com HS256 e o entrega em cookie `HttpOnly`, `SameSite=Lax` e `Secure` quando a aplicação roda com configuração de produção.

Nas requisições protegidas, o middleware verifica a assinatura e a expiração do JWT e relê do banco o usuário ativo, seu perfil, setor e a versão da sessão. A conferência de `token_version` permite invalidar tokens anteriores após a troca de senha. Se houver senha temporária, as rotas administrativas ficam bloqueadas até a troca.

### Autorização por perfil e escopo

As permissões ficam centralizadas em `config/permissions.js`. O middleware `requirePermission` verifica se a operação é permitida para o perfil. Serviços aplicam também o escopo dos registros, como no dashboard do gestor, que recebe dados do próprio setor. Na ouvidoria, a permissão de consulta é separada da permissão para registrar ações e encerrar casos.

Sob `/api/admin`, a ordem comum é verificar CSRF para métodos de escrita, autenticar, exigir a troca de senha quando pendente e verificar a permissão da operação. O cabeçalho `X-CSRF-Protection` é exigido com valor `1` nas escritas de administração e autenticação. O cabeçalho funciona em conjunto com a política de mesma origem do navegador e as regras de envio do cookie.

### Acesso público à pesquisa

O respondente usa um token individual gerado para a avaliação e enviado via `X-Evaluation-Token`. O banco armazena o hash SHA-256 desse token. A API exige correspondência entre avaliação e token para editar visita, responder perguntas ou concluir. O conjunto público de rotas oferece a configuração da pesquisa e as operações de preenchimento.

## Validação e proteção dos dados

### Validação, normalização e contexto de saída

Os esquemas Zod conferem tipos, formatos e regras de entrada no servidor. Na pesquisa, por exemplo, verificam a data, o formato do horário, as alternativas e os campos do feedback. Há normalização localizada, como a conversão do nome de usuário para minúsculas no login e a limpeza de espaços e acentos na comparação dos nomes importados da escala.

Validação e normalização cumprem tarefas específicas. Na camada SQL, os repositórios vinculam valores a parâmetros como `$1` e `$2`. Separar instruções e parâmetros preserva a interpretação do valor como dado da consulta. Quando um texto livre é exibido ou exportado, cada saída precisa tratar esse dado conforme o formato de destino.

### Limites de entrada e respostas

O Express limita o corpo JSON a 100 KB. A importação de escala usa um upload em memória, de um arquivo por requisição e até 5 MB, e aplica checagens de planilha e linhas no serviço. Esses limites ajudam a controlar entradas inesperadas. O retorno de erros de validação indica o problema ao cliente. Erros internos recebem mensagem genérica.

### Persistência, transações e mínimo acesso

O backend usa variáveis de ambiente para a conexão e o segredo do JWT. A configuração do banco permite ativar a verificação do certificado do servidor com `DB_SSL_CA_PATH`. Sem o CA configurado, a opção SSL do código cifra o tráfego e deixa a verificação do certificado desativada. É uma configuração a conferir na implantação.

A migração de segurança habilita RLS e revoga permissões dos papéis públicos da API do Supabase nas tabelas previstas. O acesso do visitante ocorre pela API Express. As regras de perfil e setor continuam sob responsabilidade da aplicação, que atua com a credencial configurada para o banco.

Chaves e restrições preservam vínculos entre avaliações, perguntas e respostas. Transações garantem a consistência entre gravações relacionadas, e bloqueios de linha em determinadas operações de finalização e ouvidoria ajudam a coordenar alterações simultâneas no mesmo registro.

## Escalabilidade e plano de evolução

### Capacidade atual

O backend reutiliza conexões PostgreSQL com um pool criado sob demanda, limitado a 10 conexões por processo no código atual. Esse reaproveitamento reduz a necessidade de abrir uma conexão a cada requisição. O número de instâncias deve respeitar o orçamento de conexões do banco, incluindo migrações, tarefas de processamento e outros clientes.

O dashboard consulta um snapshot de dados agregados em JSONB. O agendador inicia uma atualização na subida do servidor e repete a tarefa a cada oito horas enquanto o processo executa. Essa escolha reduz o custo de recomputar indicadores a cada acesso e aceita algum atraso entre a gravação de uma avaliação e sua aparição no painel.

### O que muda com mais instâncias

Como a sessão é verificada por cookie assinado e consulta ao banco, várias instâncias podem processar requisições se usarem o mesmo banco e segredo. Relê-se o cadastro a cada chamada protegida, o que melhora a atualização das permissões e adiciona uma consulta por requisição. Com três instâncias, por exemplo, o limite teórico dos pools da API é de 30 conexões.

Cada processo também executaria seu próprio agendador. Antes de escalar horizontalmente, a atualização dos snapshots deve ser atribuída a um único agendador externo ou coordenada por um bloqueio distribuído. Consultas e atualizações repetidas concorreriam por recursos do banco.

### Evolução por volume de uso

1. **Primeira etapa.** Medir latência das rotas, erros, espera por conexões e idade do snapshot em homologação. Usar um cenário com muitas respostas públicas e acessos ao painel ao mesmo tempo. Esses dados ajudam a decidir se o gargalo está no Node.js, no PostgreSQL ou na agregação.
2. **Segunda etapa.** Com crescimento do histórico, medir a consulta de atualização e considerar agregados por período e setor. Para importações maiores, avaliar uma fila e um worker próprio, aproveitando a separação entre o serviço de importação e os controllers. Filas e execução distribuída são propostas de evolução.
3. **Terceira etapa.** Para atender vários hospitais, a implantação inicial pode separar aplicações e bancos por unidade. Uma estrutura compartilhada exigiria identidade institucional e isolamento revisado em usuários, filtros, consultas e snapshots. O escopo por setor existente atende à organização interna de um hospital.

## Evidências e referências

### Evidências de implementação e testes

O PDF de origem identifica a revisão `d2aea31` e registra 129 testes de backend aprovados, 1 falha e 1 teste ignorado. A falha descrita era uma diferença entre o status esperado e o observado em um caso da suíte de autenticação relacionado à consulta da ouvidoria. O endpoint `/api/health/db` respondeu HTTP 200 naquele ambiente local. Essa rodada confirma apenas o fluxo executado no ambiente de teste e não mede a disponibilidade ou a capacidade do banco publicado.

Os números desse registro diferem dos da rodada registrada em [`validacao-etapa-8.md`](validacao-etapa-8.md), que reporta 89 testes de backend e 24 de frontend aprovados em 24/11/2026, com 1 caso condicional ignorado no backend. São registros de momentos/execuções distintos; não devem ser somados. Consulte o relatório de validação para os limites e detalhes daquela rodada.

Escalabilidade sob carga e comportamento com múltiplas instâncias são cenários para validação futura.

### Caminhos para conferir no código

| Área | Arquivo |
|---|---|
| Montagem da API | `backend/src/app.js` |
| Inicialização e encerramento | `backend/src/server.js` |
| Rotas administrativas e cadeia de proteção | `backend/src/routes/admin.routes.js` |
| Validação de sessão e usuário | `backend/src/middlewares/authenticate.js` |
| Sessão em cookie | `backend/src/services/token.service.js` |
| Validação da entrada pública | `backend/src/validators/public.validator.js` |
| Pool e transações | `backend/src/db.js` |
| Atualização do snapshot | `backend/src/jobs/dashboard-snapshot.job.js` |

### Referências técnicas

- OWASP: armazenamento de senhas e Argon2id.
- OWASP: prevenção de injeção de SQL e consultas parametrizadas.

