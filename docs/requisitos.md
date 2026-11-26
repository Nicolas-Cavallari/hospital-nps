# Especificação de requisitos

**Produto:** sistema web de avaliação e satisfação hospitalar FHDOD  
**Versão:** 1.0  
**Base desta especificação:** funcionalidades documentadas e presentes no repositório. Os requisitos devem ser confirmados com o cliente/parceiro no briefing e no aceite.

## 1. Objetivo e escopo

O sistema coleta avaliações públicas da experiência hospitalar, oferece indicadores de satisfação, administra setores e acessos, relaciona respostas a turnos/equipes e permite acompanhar manifestações da ouvidoria. O backend usa PostgreSQL, e a interface administrativa aplica permissões e recortes por perfil.

Ficam fora do escopo confirmado nesta versão: perfil Visualizador; outras escalas de pergunta além de 1–5 e NPS 0–10; e identificação de profissionais individuais nas escalas mensais. A escala mensal aceita setor, mês, data, turno e equipe.

## 2. Partes interessadas e perfis

| Perfil | Necessidade principal | Limite de acesso |
|---|---|---|
| Respondente/paciente | Avaliar o atendimento sem criar conta | Só acessa e altera sua avaliação mediante token próprio |
| Super Admin | Configurar setores, perguntas, usuários e operação geral | Acesso administrativo global autorizado |
| Gestor | Consultar indicadores e perguntas do setor vinculado | Somente o próprio setor |
| Ouvidoria | Consultar e tratar manifestações | Acesso a manifestações e ações de atendimento conforme permissões |
| TV Wall | Exibir indicadores agregados | Somente dados agregados; sem avaliações individuais |

## 3. Requisitos funcionais

| ID | Requisito | Critério de aceite / rastreio |
|---|---|---|
| RF-01 | O sistema deve disponibilizar formulário público por setor ativo. | Abrir `/pesquisa/:slug`; API `GET /api/public/surveys/:slug`; verificar pesquisa existente em [`pesquisa-publica.md`](pesquisa-publica.md). |
| RF-02 | O respondente deve informar data e horário ou turno do atendimento e iniciar uma avaliação. | API cria avaliação e emite token individual; token enviado nas operações posteriores. |
| RF-03 | O sistema deve persistir respostas durante o preenchimento e manter avaliações incompletas separadas das finalizadas. | Salvar resposta individualmente; estado incompleto não pode ser contado como finalizado. |
| RF-04 | Perguntas de atendimento devem usar escala 1–5 e o NPS global obrigatório deve usar escala 0–10. | Opções validadas no backend; NPS permite categorizar detratores 0–6, neutros 7–8 e promotores 9–10. |
| RF-05 | O sistema deve calcular NPS como percentual de promotores menos percentual de detratores. | Verificação unitária documentada em [`validacao-etapa-8.md`](validacao-etapa-8.md). |
| RF-06 | O respondente pode pular perguntas opcionais, mas não concluir enquanto houver resposta obrigatória ausente. | API valida a conclusão; respostas opcionais ausentes são preservadas como ausentes. |
| RF-07 | Para notas NPS de 0 a 6, o respondente pode fornecer feedback opcional e solicitar retorno com consentimento e contato. | Validar regras do feedback e criação transacional de manifestação quando aplicável. |
| RF-08 | Usuários administrativos devem autenticar-se; a senha temporária exige troca no primeiro acesso. | Sessão autenticada, logout e troca de senha; rotas verificam sessão e permissões. |
| RF-09 | Super Admin deve gerenciar usuários, setores, perguntas, turnos e equipes. | CRUD conforme as rotas administrativas e regras de perfil. |
| RF-10 | Gestor deve consultar resultados e perguntas somente do próprio setor. | Tentativas com outro setor devem ser bloqueadas/limitadas pelo backend, mesmo alterando filtros ou URL. |
| RF-11 | Super Admin e Ouvidoria devem acessar as funções de ouvidoria autorizadas. | Consulta, registro de tentativa/providência e encerramento conforme o perfil. |
| RF-12 | O sistema deve preservar o histórico das manifestações, tentativas e ações, impedindo reabertura de caso encerrado. | Histórico rastreável e regras de transição verificadas pela suíte de ouvidoria. |
| RF-13 | Super Admin deve importar escalas mensais `.xlsx` com data, turno e equipe, mantendo o histórico de versões. | Validação de arquivo, mês, duplicidades e associação; limite documentado de 5 MB e 1.500 linhas. |
| RF-14 | O sistema deve gerar QR Code para o endereço público de pesquisa de cada setor. | QR baixável a partir da interface de setores. |
| RF-15 | O dashboard deve mostrar indicadores do hospital ou do setor autorizado, sem expor avaliações incompletas como finalizadas. | Dados agregados por filtros existentes; manter contagens/estado de completude distintos. |
| RF-16 | Os snapshots do dashboard devem atualizar a cada oito horas. | Atualização inicial e repetição programada em intervalo de oito horas; não substituir por tempo real. |
| RF-17 | O perfil TV Wall deve exibir somente indicadores agregados. | Requisição exige o perfil; resposta não contém linhas de respostas individuais. |
| RF-18 | O sistema deve oferecer documentação interativa para consultar e experimentar a API. | Swagger UI em `/api/docs` no desenvolvimento; guia em [`api-testes.md`](api-testes.md). |

## 4. Requisitos não funcionais

| ID | Requisito | Verificação / evidência |
|---|---|---|
| RNF-01 | Autenticação, autorização por perfil e escopo de setor devem ser verificadas no backend. | Testes de permissões e rotas; nunca depender apenas de ocultação no frontend. |
| RNF-02 | Senhas devem ser armazenadas como hash Argon2id; tokens públicos não devem ser armazenados em texto puro. | Testes e implementação em `backend/src/services/` e migrations. |
| RNF-03 | Cookies de sessão devem usar atributos de segurança; escritas protegidas devem exigir CSRF. | Verificar `HttpOnly`, `SameSite`, `Secure` em produção e `X-CSRF-Protection: 1`. |
| RNF-04 | Entrada deve ser validada no servidor e consultas SQL devem usar parâmetros. | Esquemas Zod e repositórios PostgreSQL. |
| RNF-05 | Dados identificáveis e textos de manifestação devem ser acessíveis somente a perfis autorizados. TV Wall não apresenta respostas individuais. | Testes por perfil e inspeção da resposta da API. |
| RNF-06 | O sistema deve preservar integridade e histórico das respostas e manifestações. | Chaves, restrições, transações e testes de integração. |
| RNF-07 | A interface deve ser responsiva e manter navegação coerente em telas móveis e desktop. | Plano de teste visual em [`plano-e-relatorio-de-testes.md`](plano-e-relatorio-de-testes.md); validação visual permanece pendente conforme relatório. |
| RNF-08 | A arquitetura deve permitir evolução modular sem acoplar regras de negócio à camada HTTP. | Camadas de rotas, controllers, serviços e repositories descritas em [`arquitetura-backend.md`](arquitetura-backend.md). |
| RNF-09 | A conexão com o PostgreSQL deve usar TLS; a validação do certificado deve ser configurada no ambiente. | `DB_SSL=true` e `DB_SSL_CA_PATH`; o estado conhecido do ambiente está registrado no relatório de validação. |
| RNF-10 | Dashboards devem respeitar a atualização de snapshots a cada oito horas. | Agendador e teste de intervalo; resultados podem refletir dados com atraso de até o ciclo de atualização. |

## 5. Regras de negócio

1. A pergunta geral de NPS é obrigatória, global e usa valores de 0 a 10.
2. Perguntas por setor usam valores de 1 a 5; perguntas opcionais podem ficar sem resposta.
3. NPS = `% promotores (9–10) - % detratores (0–6)`; neutros (7–8) entram no total de respostas válidas, mas não somam nem subtraem pontos.
4. A métrica de avaliações positivas para escala 1–5 considera notas 4 e 5, conforme decisão registrada no projeto. Não confundir essa métrica com o NPS.
5. Avaliação incompleta não deve ser contada como avaliação finalizada. Indicadores específicos de respostas registradas podem considerar respostas salvas, mantendo o estado de conclusão distinto.
6. Gestores consultam somente o setor de sua conta, inclusive quando alteram parâmetros de URL, filtros ou requisições.
7. Snapshots de dashboard atualizam em intervalo de oito horas, sem atualização em tempo real.

## 6. Matriz resumida de rastreabilidade

| Requisito | Código/documentação de referência |
|---|---|
| Pesquisa, respostas, tokens e conclusão (RF-01 a RF-07) | `backend/src/routes/public.routes.js`, `backend/src/services/evaluations.service.js`, `backend/src/validators/public.validator.js`, `docs/pesquisa-publica.md` |
| Login e permissões (RF-08, RF-10, RNF-01 a RNF-05) | `backend/src/routes/auth.routes.js`, `backend/src/routes/admin.routes.js`, `backend/src/middlewares/`, `backend/src/config/permissions.js`, `docs/autenticacao-e-permissoes.md` |
| Cadastros e escalas (RF-09, RF-13, RF-14) | `backend/src/routes/admin.routes.js`, `backend/src/services/management.service.js`, `backend/src/services/schedule-imports.service.js` |
| Ouvidoria (RF-11, RF-12) | `backend/src/services/ombudsman.service.js`, `backend/test/ombudsman.test.js`, `docs/ouvidoria.md` |
| Indicadores e atualização (RF-15 a RF-17, RNF-10) | `backend/src/services/dashboard.service.js`, `backend/src/jobs/dashboard-snapshot.job.js`, `backend/src/services/tvwall.service.js` |
| API documentada (RF-18) | `backend/src/openapi.js`, `docs/api-testes.md` |

## 7. Validação pelo cliente

Esta especificação foi compilada a partir do código e das documentações disponíveis. O briefing formal, a prioridade de cada requisito e o aceite do cliente devem ser registrados pela equipe antes da entrega final. Para cada requisito, a dupla deve anexar evidência de teste e registrar aprovado, reprovado ou não executado; não declarar como aceite o que foi apenas inspecionado no código.

