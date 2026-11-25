# Modelo de dados (Etapa 3)

PostgreSQL no Supabase. As tabelas ficam no schema `public`, são criadas por migrações SQL em
`backend/migrations/` e acessadas **somente pelo backend** (a API automática do Supabase fica fechada por RLS).

## Diagrama

```mermaid
erDiagram
  sectors ||--o{ users : "gestor pertence a"
  sectors ||--o{ teams : possui
  shifts  ||--o{ teams : "turno da equipe"
  sectors ||--o{ questions : "perguntas do setor"
  questions ||--|{ question_options : "alternativas"
  sectors ||--o{ evaluations : recebe
  shifts  |o--o{ evaluations : "turno informado"
  teams   |o--o{ evaluations : "equipe atribuída"
  evaluations ||--o{ answers : "respostas"
  questions ||--o{ answers : "respondida em"
  question_options ||--o{ answers : "valor escolhido"
  evaluations ||--o| ombudsman_cases : "gera (nota 0 a 6)"
  ombudsman_cases ||--o{ ombudsman_contact_attempts : "tentativas"
  ombudsman_cases ||--o{ ombudsman_case_actions : "providências"
  sectors ||--o{ schedule_imports : "escalas mensais"
  schedule_imports ||--o{ schedule_import_entries : "versões preservadas"
  teams ||--o{ schedule_import_entries : "equipe no turno e data"
  users ||--o{ ombudsman_contact_attempts : registra
  users ||--o{ ombudsman_case_actions : registra
```

## Tabelas

| Tabela | Papel |
|---|---|
| `sectors` | Setores; o `slug` forma a URL pública `/pesquisa/:slug`; `is_active` fecha/reabre a pesquisa do setor |
| `shifts` | Turnos cadastrados (nome + horário; fim menor que início = atravessa a meia-noite) |
| `teams` | Equipes (A/B...) de um setor, ligadas a um turno |
| `users` | Usuários internos: `super_admin`, `gestor` (com setor), `ouvidoria` e `tv_wall`; só `password_hash`; `must_change_password`; `token_version` (derruba sessões ao trocar a senha ou desativar) |
| `questions` | Perguntas de setor e a pergunta de NPS (`is_nps`, sem setor); obrigatória/opcional, ativa/inativa, ordem |
| `question_options` | Alternativas de cada pergunta (valor 0–10 + rótulo opcional): escala 1–5 ou NPS 0–10 |
| `evaluations` | Uma avaliação por respondente anônimo: setor, data/hora/turno, equipe, estado, nota de NPS, hash do token |
| `answers` | Uma linha por pergunta de cada avaliação (valor ou "pulada") |
| `ombudsman_cases` | Atendimento criado a partir do feedback: código, tipo, texto, contato/consentimento, situação e encerramento |
| `ombudsman_contact_attempts` | Tentativas de contato (numeradas pelo banco), resultado e interesse em continuar |
| `ombudsman_case_actions` | Providências e andamento do atendimento |
| `app_settings` | Configurações gerais (linha única): link do texto legal, definido pelo Super Admin |
| `schedule_imports` | Histórico das versões de escala importadas por setor e mês |
| `schedule_import_entries` | Associação de data + turno + equipe, vinculada à versão importada |

Os feedbacks e os atendimentos ficam na **mesma tabela** (`ombudsman_cases`), já que cada feedback gera
exatamente um atendimento. O NPS não tem tabela própria: é uma pergunta (`is_nps`) respondida em `answers`.

## Regras garantidas pelo próprio banco

| Regra | Como é garantida |
|---|---|
| Senha nunca em texto puro | `users.password_hash` só aceita formato de hash argon2/bcrypt (CHECK) |
| Gestor sempre tem setor; outros perfis não | CHECK em `users` |
| Só uma pergunta de NPS ativa; NPS é global | Índice único parcial + CHECK em `questions` |
| Pergunta com respostas não é apagada, só desativada | `answers` → `questions` e → `question_options` com `ON DELETE RESTRICT`; não muda de setor/tipo com respostas |
| Resposta salva individualmente; corrigir = substituir | PK `(evaluation_id, question_id)` + `INSERT ... ON CONFLICT DO UPDATE`; respostas nunca são apagadas |
| Valor respondido é uma alternativa da pergunta | FK composta `(question_id, value)` |
| Obrigatória e NPS não podem ser puladas; pergunta do setor certo e ativa | Gatilho `answers_guard` |
| Avaliação incompleta x completa; só completa com NPS | `status` + CHECKs em `evaluations` |
| Avaliação finalizada é imutável; nada é excluído | Gatilhos de `evaluations` e `answers`. Única exceção: definir a equipe quando ainda não havia (ver abaixo) |
| Horário **ou** turno informado; equipe do mesmo setor | CHECK + FK composta `(team_id, sector_id)` |
| `evaluations.nps_score` sempre igual à resposta de NPS | Gatilho `answers_sync_nps` |
| Feedback só para nota 0–6; código próprio e único | Gatilho + sequência (`OUV-AAAA-NNNNNN`) |
| Retorno pedido ⇒ celular + consentimento; anônimo ⇒ nenhum dos dois | CHECK `ombudsman_cases_contact_consistency` |
| Atendimento encerrado não reabre nem recebe novos registros | Gatilhos em `ombudsman_*` |
| Histórico de tentativas e providências é só de inclusão | Gatilhos `forbid_update_delete` |
| Conteúdo original do feedback não muda | Gatilho `ombudsman_cases_guard_update` |
| Banco fechado para a API pública do Supabase | RLS ativado sem políticas + privilégios de `anon`/`authenticated` retirados |

## Regra de escala mensal

- O Super Admin pode importar um arquivo `.xlsx` com as colunas `Data`, `Turno` e `Equipe`, em `/admin/cadastros` → **Escalas mensais**. A combinação setor + data + turno resolve a equipe.
- Cada nova importação do mesmo setor/mês passa a ser a versão vigente para associação; as versões anteriores permanecem no histórico. Respostas existentes com equipe definida não são sobrescritas; respostas sem equipe correspondente podem ser preenchidas pela escala importada.
- Se não houver escala para a data/turno, mantém-se a regra existente: atribuir automaticamente quando houver uma única equipe ativa no setor/turno; com várias equipes, deixar a equipe nula.

As demais regras descritas neste documento são aplicadas pelas migrações e pelos módulos implementados. NPS e dashboards são calculados a partir das respostas; snapshots agregados são atualizados a cada oito horas. O dashboard aberto também busca o snapshot novamente nesse intervalo. O perfil `tv_wall`, adicionado por migração, só consulta indicadores agregados por uma rota própria; não recebe linhas individuais.
