# Plano e relatório de testes

## 1. Objetivo

Definir como validar regras de negócio, API, permissões, persistência e interface do Hospital NPS e registrar evidências sem confundir inspeção de código com teste executado.

## 2. Níveis e técnicas

| Nível | Escopo | Como executar | Evidência esperada |
|---|---|---|---|
| Unitário | Funções de domínio sem banco, como classificação e cálculo de NPS, validação de turnos e permissões. | `npm test` (backend e frontend) e revisar a saída de cada pacote. | Resultado de cada teste, falhas e itens ignorados. |
| Integração | API, autenticação, transações, migrations, consultas e regras de acesso com PostgreSQL de teste. | Suítes dedicadas e variáveis de teste documentadas abaixo. | Código de saída, totais e estado do banco após execução. |
| Funcional/API | Fluxos reais por HTTP usando Swagger ou cliente HTTP: login, pesquisa, cadastro, dashboards e ouvidoria. | `http://localhost:3001/api/docs` e `docs/api-testes.md`. | Método/rota, perfil, status esperado/observado e dados fictícios usados. |
| Interface | Jornadas de paciente e perfis administrativos, validação visual e responsividade. | Navegador em 390×844, 800×1280 e 1280×800; testar foco, teclado, toque, navegação e deep links. | Capturas, navegador/tamanho, fluxo, resultado e defeitos encontrados. |
| Segurança | Autorização por setor/perfil, CSRF, sessão, validação de entradas e exposição de dados. | Testes negativos com contas de teste e inspeção das respostas da API. | Evidência de bloqueio (ex. 401/403) e confirmação de ausência de dados fora do escopo. |

## 3. Casos mínimos de teste

### NPS e respostas

- Verificar classificação: 0 e 6 detratores; 7 e 8 neutros; 9 e 10 promotores.
- Verificar fórmula `NPS = % promotores - % detratores` com dados controlados, incluindo 100% promotores, 100% detratores, neutros e conjunto sem respostas válidas.
- Verificar que neutros participam do denominador dos percentuais, mas não somam nem subtraem diretamente pontos.
- Verificar que a métrica de escala positiva considera notas 4 e 5 e não se confunde com NPS.
- Salvar respostas de uma avaliação incompleta; confirmar que os indicadores de respostas registradas podem considerá-las quando aplicável, enquanto a contagem de avaliações finalizadas continua separada.
- Confirmar que avaliações incompletas não aparecem como finalizadas e que campos obrigatórios impedem conclusão.

### Acesso e privacidade

- Sem sessão e com cookie inválido, rotas administrativas devem negar acesso.
- Alterações administrativas sem `X-CSRF-Protection: 1` devem ser negadas.
- Gestor do setor A tentando consultar o setor B por URL, query string ou corpo deve receber apenas escopo A ou uma negação, sem dados de B.
- Ouvidoria deve poder consultar e registrar ações autorizadas; outros perfis devem ser limitados.
- TV Wall deve exigir perfil próprio e retornar somente dados agregados.
- Token público de uma avaliação não deve permitir editar outra avaliação.

### Persistência e fluxo

- Testar gravação/substituição de resposta, finalização, criação transacional de manifestação, importação de escala, preservação de versões e bloqueio de reabertura de manifestação encerrada.
- Para alterações multi-registro, forçar erro em uma etapa e verificar rollback.
- Aplicar migrations somente em banco de desenvolvimento/teste até conferir o destino.

## 4. Comandos e segurança do ambiente

Na raiz do repositório:

```powershell
npm.cmd test
npm.cmd run build:frontend
npm.cmd run db:test
npm.cmd run auth:test
npm.cmd run survey:test
npm.cmd run ouvidoria:test
```

Os testes com banco devem usar um banco de teste separado, migrado e com dados fictícios. Configure `TEST_DATABASE_URL` apenas no ambiente do processo de teste; não coloque a URL em documentação, commit, captura de tela ou chat. Não aponte testes destrutivos para produção. O `auth:test` cria/remove registros próprios, portanto exige especial cuidado com o banco de destino. Leia os scripts antes de executar e confira as condições exigidas.

## 5. Relatório de execuções registradas

O relatório a seguir resume evidências já registradas em [`validacao-etapa-8.md`](validacao-etapa-8.md); não representa uma nova execução feita durante a criação deste documento.

| Data/rodada registrada | Execução | Resultado anotado | Limites |
|---|---|---|---|
| 24/11/2026 | Suíte completa backend | 89 aprovados, 0 falhas, 1 caso condicional ignorado. | Suíte dedicada de autenticação com banco de teste não executada. |
| 24/11/2026 | Suíte frontend | 24 aprovados. | Testes visuais em navegador/dispositivos não substituídos por essa suíte. |
| 24/11/2026 | Build de produção frontend | Aprovado; Vite compilou 2.006 módulos. | Não comprova deploy ou funcionamento de deep links no provedor. |
| 24/11/2026 | Teste controlado do TV Wall | NPS baseado em avaliações completas; médias/positivas incluíram respostas registradas em incompletas conforme regra; contagens separadas; sem linhas individuais. | Ambiente e fixtures descritos no relatório de validação. |
| 24/11/2026 | Smoke HTTP local | `/api/health` e `/api/health/db` responderam 200; `GET /api/tv-wall` sem sessão respondeu 401. | Não equivale a validação de produção. |
| 24/11/2026 | Banco/migrações | Conexão verificada; dry-run sem migrations pendentes; tabela de snapshots e dados ativos encontrados. | Checagem de estado, sem alteração de esquema/cadastros. |
| Rodada histórica citada no PDF de arquitetura | Backend | 129 aprovados, 1 falha, 1 ignorado; falha ligada ao status em caso da suíte de autenticação/ouvidoria. | Registro separado do de 24/11; números não somados. Consultar [`arquitetura-backend.md`](arquitetura-backend.md) e reconciliar a origem da divergência antes de uma entrega formal. |
| 26/11/2026, documentação Swagger | Smoke da documentação | UI e JSON OpenAPI responderam 200; especificação 3.0.3 com 33 caminhos; verificações `node --check` e `git diff --check` sem erro. | Não foram executadas chamadas de mutação nem a suíte integral nesta rodada. |

## 6. Pendências de validação

- Executar a suíte dedicada de autenticação em banco de teste isolado.
- Fazer homologação visual/interativa dos perfis, telas responsivas, acessibilidade e deep links no navegador.
- Reconciliar a diferença entre totais de testes registrados no PDF de arquitetura e no relatório de validação.
- Registrar evidências do aceite do cliente/briefing.
- Verificar TLS com CA configurado e validar a implantação no ambiente de destino; o relatório atual registra que a cadeia do certificado ainda não era validada.

