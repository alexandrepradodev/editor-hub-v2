# Migração de Arquitetura — Nitro Editor Hub v2

> **Data:** 22/04/2026
> **Status:** Proposta / Análise de impacto
> **Escopo:** Migrar de Supabase (BaaS) para arquitetura própria no Railway (Postgres gerenciado + Backend próprio + ETL dedicado + JWT próprio)

---

## 1. Cenário atual do BI

### 1.1 Visão geral

O Nitro Editor Hub é, hoje, uma **SPA (Single Page Application)** em Vite + React + TypeScript que fala **diretamente** com o Supabase. Não existe backend próprio: toda a lógica de negócio roda no browser do usuário, e a "API" é o PostgREST autogerado pelo Supabase.

```
┌─────────────────────┐         ┌──────────────────────────────┐
│   Browser (SPA)     │         │         Supabase             │
│  Vite + React 18    │◄───────►│  ┌────────────────────────┐  │
│  React Query        │  HTTPS  │  │ PostgREST (auto API)   │  │
│  @supabase/supabase │         │  │ Auth (JWT gerenciado)  │  │
│  Lógica de negócio  │         │  │ Postgres (12 tabelas)  │  │
│  Credencial do DB   │         │  │ Realtime / Storage     │  │
└─────────────────────┘         │  └────────────────────────┘  │
                                └──────────────────────────────┘
```

### 1.2 Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Vite 5 + React 18 + TypeScript 5 |
| UI | Tailwind 3 + shadcn/ui + Radix + Recharts |
| Estado server | TanStack React Query 5 |
| Formulários | React Hook Form + Zod |
| Importação | SheetJS (XLSX) carregado via CDN |
| Banco | Postgres (Supabase) |
| Auth | Supabase Auth (JWT gerenciado) |
| API | PostgREST autogerado |
| Roteamento | React Router DOM 6 |

### 1.3 Modelo de dados (Supabase)

12 tabelas, 11 migrations entre fev/2026 e abr/2026:

- **`user_roles`** — roles `head` / `editor`
- **`profiles`** — dados do usuário
- **`editors`** — cadastro de colaboradores (Criativos/VSL)
- **`periods`** — períodos faturáveis (mês/ano, open/closed)
- **`vsl_entries`** — campanhas VSL / Lead / ML / Troca / Upsell
- **`vsl_editor_evaluations`** — avaliações de KPI por editor (com colunas `GENERATED`)
- **`ad_entries`** — anúncios / creativos (FB/YT/TK/Taboola)
- **`qualidade_levas`** — bonificação por qualidade de levas (JSONB)
- **`validations`** — validações criativas / lead_ml / vsl_squad / troca_squad
- **`manual_adjustments`** — ajustes manuais de valores
- **`monthly_closings`** — fechamento mensal consolidado por editor
- **`calendar_tasks`** — tarefas de calendário (master table, com trigger de validação)

### 1.4 Fluxo atual de autenticação

Arquivo: `src/contexts/AuthContext.tsx`.

- Login usa `supabase.auth.signInWithPassword()`.
- Signup usa `supabase.auth.signUp()`. Se for o primeiro usuário, vira `head`; demais viram `editor`.
- Sessão (JWT) é guardada em `localStorage` pelo cliente Supabase, com autorefresh habilitado.
- A role do usuário é buscada da tabela `user_roles` e mantida em memória.

### 1.5 Stack de autorização

- **RLS (Row Level Security):** ⚠️ **DESABILITADO em todas as tabelas** desde a migration `20260220172009`.
- **Autorização a nível de aplicação:** não existe — o frontend simplesmente renderiza menus/páginas conforme a role, mas o banco aceita qualquer operação de qualquer usuário autenticado.

---

## 2. Problemas do cenário atual

Esta é a parte crítica deste documento. Os problemas abaixo são **os motivos pelos quais a migração está sendo considerada**. Eles existem hoje, em produção, e têm impacto real.

### 2.1 Supabase servindo como backend — arquitetura "thin server"

**O que acontece hoje:** não existe um backend nosso. O browser abre conexão direta com o banco de dados (via PostgREST) e executa queries arbitrárias. O Supabase é, ao mesmo tempo, banco, API e serviço de auth.

**Consequências:**
- **Lógica de negócio espalhada no frontend.** Cálculos de KPI, regras de bonificação, fechamento mensal, validação de dados — tudo roda no navegador. Qualquer pessoa com DevTools aberto consegue ver a regra, alterar a request e enviar valores que passariam despercebidos.
- **Impossível fazer validação server-side real.** Não há onde colocar regras de "editor X não pode mexer em fechamento de outro editor". O único ponto de controle seria RLS — que está desligado (ver 2.2).
- **Impossível adicionar lógica que não cabe no browser.** Integração com Redtrack, Meta Ads, envio de e-mail, geração de relatório PDF, webhook recebido de terceiros — nada disso tem onde morar hoje.
- **Vendor lock-in alto.** PostgREST, Realtime e Auth do Supabase criam amarração: se amanhã o Supabase subir o preço ou degradar o serviço, a migração é proporcional ao tamanho do projeto (essencialmente este documento).
- **Operação opaca.** Não temos logs estruturados de quem fez o quê, não temos métricas de latência por rota, não temos rate limit. O que o Supabase entrega no dashboard é genérico.

### 2.2 Falta de segurança — RLS desabilitado e ausência de autorização

**O que acontece hoje:** a migration `20260220172009_6e84679e-d400-4499-bdce-82dab8d3cbe9.sql` desligou RLS em todas as tabelas. A chave pública do Supabase (`VITE_SUPABASE_PUBLISHABLE_KEY`) está embutida no bundle do frontend.

**Consequências diretas (impacto real, não hipotético):**
- **Qualquer usuário autenticado lê e escreve qualquer dado.** Um editor pode:
  - Listar o salário (`monthly_closings.total_final`) de todos os colegas.
  - Listar ajustes manuais (`manual_adjustments.justificativa`) de qualquer editor.
  - Alterar sua própria bonificação em `qualidade_levas` ou suas avaliações em `vsl_editor_evaluations`.
  - Apagar qualquer linha de qualquer tabela.
- **A chave publishable está no bundle.** Isso é esperado num modelo BaaS com RLS ligado — sem RLS, a mesma chave passa a ser uma "porta aberta" para o banco.
- **Sem auditoria.** Se um valor financeiro mudar, não há registro de quem alterou, quando, nem qual era o valor anterior. Em caso de discussão de fechamento, não existe evidência.
- **Sem segregação real entre `head` e `editor`.** A diferença entre roles está apenas no que o frontend **mostra**, não no que o banco **permite**. Um editor minimamente curioso tem acesso total.
- **Bulk insert sem defesa.** A `ImportarPage` faz `INSERT` em lote sem UNIQUE constraint de negócio — dá para reenviar o mesmo Excel duas vezes e duplicar lançamentos financeiros.

Este é, de longe, o problema mais grave do cenário atual. **Dados salariais estão efetivamente públicos para qualquer um que faça login.**

### 2.3 Ausência de controle sobre credenciais e senhas

**O que acontece hoje:** toda a gestão de senha é delegada ao Supabase Auth. Nenhuma linha de código nossa toca em hashing, verificação, reset ou rotação de senha.

**Consequências:**
- **Não controlamos o algoritmo nem a configuração de hash.** O Supabase usa bcrypt internamente, mas não temos governança sobre parâmetros, rotação ou migração. Se um dia for necessário aumentar o custo do bcrypt ou trocar para argon2id, dependemos de o Supabase fazer.
- **Não temos política de senha própria.** Regras como "mínimo 12 caracteres, bloquear senhas vazadas" dependem de configuração limitada do painel do Supabase; não há como injetar verificação customizada (ex. integrar com Have I Been Pwned) porque não existe lugar no código para isso.
- **Sem 2FA nativo no fluxo atual.** Para BI com dados financeiros, MFA deveria ser requisito — e não está.
- **Migração de senhas no futuro é complicada.** No dia em que sairmos do Supabase, precisamos ou importar os hashes bcrypt (acoplamento ao formato deles) ou forçar todo mundo a resetar a senha. Quanto mais tempo no Supabase, maior a base de usuários presa a esse formato.
- **Sessão em `localStorage`.** O JWT fica acessível a qualquer script que rode na página (XSS). `httpOnly cookies` não são opção enquanto a auth é do Supabase e o cliente é 100% no browser.

### 2.4 Performance — dívidas latentes

**O que acontece hoje:** o volume de dados ainda é baixo (<100 registros por período), então o BI parece rápido. Mas existem dívidas que vão aparecer proporcionalmente ao crescimento:

| Problema | Impacto atual | Impacto com crescimento |
|---|---|---|
| Sem índices explícitos além das PKs | Imperceptível | Lentidão proporcional ao volume |
| Dashboard dispara 6–8 queries em paralelo, sem `select` reduzido | OK | Tráfego de rede cresce linearmente |
| Fechamento recalcula tudo em memória no frontend | OK | Trava o navegador em volumes maiores |
| Query em 2 etapas em `vsl_editor_evaluations` (falta coluna denormalizada) | 1 RTT extra | 2 RTTs desnecessários por carga |
| `staleTime` de 30s agressivo para dados financeiros | Cache invalida cedo | Re-fetches frequentes |
| Sem materialized views / agregações no banco | Tudo calculado on-the-fly | Dashboard lento |
| Volume futuro com integrações (Redtrack, Meta) | — | O modelo direto-do-browser não escala |

### 2.5 Ingestão de dados — manual, frágil e sem auditoria

**O que acontece hoje:** a única "ingestão" existente é a `ImportarPage.tsx` — alguém baixa um Excel manualmente, sobe na página, e o frontend faz `INSERT` em lote direto no banco.

**Consequências:**
- Não existe integração automática com Redtrack, Meta Ads, ou qualquer fonte externa.
- Depende de um humano lembrar de importar no dia certo.
- Parse de datas, nomes/apelidos, KPIs — tudo em JavaScript no browser, sem testes sistemáticos.
- Upload duplicado = dados duplicados (sem UNIQUE constraint de negócio).
- Zero log do que foi importado, por quem, em que data.

### 2.6 Operação e observabilidade

- Não existe ambiente de **staging** isolado.
- Não existe **pipeline de CI/CD** — o deploy é feito pela Lovable.
- Não existe **backup externo** além do que o Supabase faz no plano contratado.
- Não existe **monitoramento de erros** (Sentry etc.) nem **alertas**.
- Não existe **rate limit** de qualquer tipo — um usuário (ou um script) pode abrir 10.000 requests e não acontece nada do nosso lado.

---

## 3. Arquitetura alvo (proposta)

### 3.1 Diagrama

```
┌─────────────────────┐       ┌──────────────────────┐       ┌───────────────────────┐
│   Browser (SPA)     │       │  Backend próprio      │       │  Postgres (Railway)   │
│  Vite + React 18    │◄─────►│  Node.js (API + Auth) │◄─────►│  Banco relacional     │
│  React Query        │ REST  │  JWT próprio (HS256/  │  SQL  │  + índices            │
│  Sem acesso direto  │       │  RS256)               │       │  + RLS opcional       │
│  ao DB              │       │  Validação Zod        │       │  + views / MVs        │
└─────────────────────┘       │  Rate limit           │       └──────────▲────────────┘
                              └───────▲───────────────┘                  │
                                      │                                  │
                                      │                                  │
                              ┌───────┴────────────────────────┐         │
                              │  Worker de ETL (Docker sep.)    │────────┘
                              │  - Ingestão Redtrack / Meta     │    apenas escreve
                              │  - Normalização / dedup          │
                              │  - Agregações p/ dashboards      │
                              │  - Schedule (cron ou fila)       │
                              └────────────────────────────────┘
```

### 3.2 O que cada problema da seção 2 resolve

| Problema (ver §2) | Como a nova arquitetura resolve |
|---|---|
| 2.1 Supabase como backend | Backend próprio centraliza lógica; frontend nunca mais fala com DB |
| 2.2 RLS off / dados salariais abertos | Credenciais do DB ficam no backend; autorização por role no middleware (`head`/`editor`); auditoria via triggers |
| 2.3 Sem controle de senhas | Hashing próprio (argon2id), política customizável, 2FA possível, refresh token em `httpOnly` cookie |
| 2.4 Performance latente | Índices, materialized views refrescadas pelo worker, agregações em SQL, cache no backend |
| 2.5 Ingestão manual | Worker ETL em container separado, integrações Redtrack/Meta, dedup no pipeline |
| 2.6 Observabilidade | Logs estruturados no backend, Sentry, rate limit, staging real, CI/CD |

### 3.3 Componentes

1. **Frontend (mudança cirúrgica)** — continua em Vite + React. Troca `supabase-js` por um `apiClient` próprio (fetch/axios) que fala com o backend via JWT.
2. **Backend próprio** — sugestão: Node.js com **Fastify** ou **NestJS**, ou Python com **FastAPI**. Responsável por:
   - Autenticação JWT (próprio, com refresh tokens)
   - Autorização por role (`head` / `editor`)
   - Rotas REST substituindo PostgREST
   - Regras de negócio (cálculos de KPI, fechamento mensal) movidas para cá
   - Validação com Zod/class-validator
   - Observabilidade (logs estruturados, traces, Sentry)
3. **Postgres gerenciado no Railway** — banco dedicado, migrations versionadas (Prisma, Drizzle ou Knex).
4. **ETL em container Docker separado** — worker independente, serviço Railway separado. Executa em schedule (cron) ou fila (BullMQ/Redis). Isolado para:
   - Não competir por recursos com a API síncrona
   - Ingestão de APIs externas (Redtrack, Meta Ads)
   - Carga em lote (substitui a `ImportarPage`)
   - Gerar tabelas/MVs agregadas que tornam o BI rápido

### 3.4 Performance do BI — como fica rápido

| Técnica | O que resolve |
|---|---|
| Índices compostos em `(period_id, editor_id)`, `(period_id)`, `(status)` | Filtros de página ficam O(log n) |
| Materialized views para dashboards (`dashboard_summary_monthly`) | Dashboard carrega em 1 query pré-calculada |
| Refresh de MVs no worker de ETL (ex. a cada 5 min) | Frontend nunca espera cálculo |
| Agregações feitas em SQL (não em JS no browser) | Elimina trava no navegador em volumes grandes |
| Cache de resposta HTTP (ETag ou Redis) no backend | Queries repetidas de múltiplos usuários batem cache |
| Desnormalização estratégica (ex. `tipo` em `vsl_editor_evaluations`) | Elimina query em 2 etapas |
| Connection pooling (PgBouncer ou via driver) | Suporta concorrência sem esgotar conexões |

---

## 4. Impactos técnicos

### 4.1 Mudanças no frontend

- **Remover:** `src/integrations/supabase/`, `src/lib/supabaseClient.ts`, dependência `@supabase/supabase-js`.
- **Adicionar:** `apiClient` com interceptor de JWT, refresh automático em 401.
- **Refatorar:** `src/hooks/useData.ts` e todas as `*Page.tsx` que hoje chamam `.from('tabela')` — passam a chamar `GET /api/periods`, `GET /api/editors`, etc.
- **Refatorar:** `AuthContext.tsx` — `signIn` passa a fazer `POST /api/auth/login` e armazenar access token em memória + refresh em cookie `httpOnly`.
- **Refatorar:** `ImportarPage.tsx` — em vez de `INSERT` direto, envia arquivo para endpoint do backend, que repassa ao worker de ETL (ou publica numa fila).
- **Refatorar (pesado):** `FechamentoPage.tsx` — move cálculo de fechamento para o backend; o frontend só exibe o resultado.

**Volume:** 14 páginas consomem dados; cada uma tem entre 1 e 8 queries. Estimativa de ~60–80 chamadas a substituir.

### 4.2 Mudanças no banco

- **Migrations:** reescrever as 11 migrations atuais para o formato da ferramenta escolhida. Schema em si muda pouco.
- **RLS:** recomendação é **manter desligado** (só o backend fala com o DB) e fazer autorização no backend — simplifica operação e testes.
- **Índices:** criar na migration inicial.
- **Funções:** `has_role()` vira código no backend; `GENERATED columns` e triggers podem continuar no Postgres (são portáveis).
- **Auditoria:** adicionar tabela `audit_log` + triggers em `monthly_closings`, `manual_adjustments`, `vsl_editor_evaluations`.

### 4.3 Autenticação JWT própria

- **Access token:** curto (15 min), HS256 ou RS256.
- **Refresh token:** longo (7–30 dias), em `httpOnly cookie` (protege contra XSS — ganho direto sobre `localStorage` atual).
- **Claims:** `sub` (user_id), `role`, `iat`, `exp`. Sem dado sensível.
- **Revogação:** tabela `revoked_tokens` ou rotação de chave por usuário.
- **Hashing:** **argon2id** (preferível) ou bcrypt cost 12+.
- **2FA:** possível adicionar via TOTP (biblioteca `speakeasy` ou similar).
- **Política de senha:** validável no backend — mínimo de comprimento, lista de senhas vazadas (HIBP), etc.

Trade-off honesto: você **ganha controle** e **perde conveniência**. Fluxos que o Supabase dava prontos (e-mail de confirmação, reset de senha, magic link) precisam ser implementados.

### 4.4 ETL em Docker separado

- **Linguagem:** Python (pandas, polars) ou Node.js. Python costuma ser mais natural para ETL.
- **Orquestração:** começar com cron + scripts é suficiente. Se crescer, fila (BullMQ + Redis) ou orquestrador (Dagster, Prefect).
- **Conexão ao Postgres:** via `DATABASE_URL` (mesma instância do backend), com usuário separado e permissão apenas de `INSERT/UPDATE` nas tabelas de destino.
- **Benefício imediato:** ingestão automatizada do Redtrack/Meta que hoje **não existe**.

### 4.5 Observabilidade e operação

| Item | Ferramenta sugerida |
|---|---|
| Erros | Sentry (free tier cobre o estágio atual) |
| Logs | Console estruturado → Better Stack / Grafana Loki |
| Métricas básicas | Railway dashboard nativo |
| Uptime | Better Stack Uptime / UptimeRobot |
| Backup externo | Dump diário para S3/R2 via cron (além do backup do Railway) |
| CI/CD | GitHub Actions → Railway |

---

## 5. Impacto em custo

### 5.1 Custo atual (Supabase)

| Plano Supabase | Custo | O que inclui |
|---|---|---|
| Free | US$ 0 | 500 MB DB, 2 GB egress, 50 k MAUs, projeto pausa após 7d inativo |
| Pro | **US$ 25/mês (por projeto)** | 8 GB DB, 250 GB egress, 100 k MAUs, backup diário 7d |
| Team | US$ 599/mês | SLA, SSO, compliance |

> Preços mudam. Confirmar no site oficial antes de decisão final.

Considerando uso diário e dados financeiros, o plano provável é **Pro (~US$ 25/mês)**.

### 5.2 Custo estimado no Railway

Railway cobra por uso de recurso (vCPU, RAM, rede, storage). Valores de referência (validar):

| Serviço | Config sugerida | Custo aproximado/mês |
|---|---|---|
| Postgres gerenciado | 1 vCPU / 1 GB RAM / 5 GB disco | **~US$ 10–20** |
| Backend (Node) | 512 MB RAM, baixa carga | **~US$ 5–10** |
| Worker ETL (Docker) | 512 MB RAM, uso pontual | **~US$ 5** |
| Redis (se usar fila) — opcional | 256 MB | **~US$ 5** |
| **Subtotal Railway** | | **~US$ 25–40/mês** |

Mais assinatura Hobby/Pro do Railway (US$ 5–20/mês) para rodar em produção.

### 5.3 O que deixa e o que passa a existir

**Deixa de existir:** custos do Supabase (plano Pro + add-ons eventuais).

**Passa a existir:**
- Infraestrutura Railway (acima).
- **E-mail transacional** — Resend (free até 3k/mês, depois ~US$ 20/mês), SendGrid, SES. Supabase entregava isso.
- **Monitoramento** — Sentry free tier cobre; Better Stack ~US$ 0–30/mês se precisar mais.
- **Backup externo** — ~US$ 1/mês em S3/R2.

### 5.4 Custo real principal: tempo de desenvolvimento

Este é o custo que **mais pesa** — e costuma ser subestimado:

| Frente | Esforço relativo |
|---|---|
| Subir Postgres no Railway + migrar schema + migrations | Pequeno |
| Backend novo (auth, CRUD das 12 tabelas, validação) | Grande |
| Refatorar 14 páginas do frontend para novo cliente | Médio |
| Autenticação JWT própria (login, refresh, reset por e-mail, revogação) | Médio-grande |
| Worker de ETL + primeira integração (ex. Redtrack) | Médio |
| Migração de dados de produção sem downtime | Médio |
| Observabilidade, backup, staging environment | Pequeno-médio |

Evito estimativa em horas porque varia muito com o time. Mas é honesto dizer: **é uma reescrita significativa**, não um retoque.

---

## 6. Riscos e considerações

1. **Perda de features "de graça" do Supabase** — Realtime, Storage, Edge Functions, dashboard administrativo. Se forem necessários, recriar com ferramentas equivalentes (Socket.io, S3/R2, endpoints dedicados).

2. **Migração de dados em produção** — `pg_dump` + `pg_restore` em janela de manutenção, ou replicação lógica para zero-downtime.

3. **Migração de senhas** — Supabase hashea com bcrypt. Duas opções: (a) importar os hashes para o novo backend (se também usar bcrypt) e migrar para argon2id no próximo login do usuário, ou (b) exigir reset de senha de todos (mais seguro, mais atrito).

4. **Novo ponto único de falha: o backend** — com RLS desligado, a autorização fica 100% no middleware. Um bug = vazamento. Mitigação: **testes de integração de autorização** cobrindo cada rota (editor não pode ver `monthly_closings` de outro editor, etc.).

5. **ETL é peça nova** — introduz novos modos de falha (job falha silenciosamente, dados desatualizados, duplicatas). Requer dashboard de saúde + alertas.

6. **Deploy mais complexo** — 3 serviços com deploys coordenados; migrations precisam rodar antes do backend subir; rollback mais elaborado. Exige pipeline sério (GitHub Actions → Railway).

7. **Vendor lock-in muda de forma, não desaparece** — hoje é Supabase, depois é Railway. Diferença: stack fica 100% portável (Postgres, Node, Docker). Migrar de Railway para outro provedor amanhã é trivial comparado a sair do Supabase hoje.

---

## 7. Resumo executivo

| Dimensão | Antes (Supabase) | Depois (Railway + Backend próprio) |
|---|---|---|
| Arquitetura | SPA falando direto com Postgres | SPA → API → DB, + ETL isolado |
| Lógica de negócio | Frontend + colunas `GENERATED` | Backend (serviço dedicado) |
| Autenticação | Supabase Auth (sem controle) | JWT próprio, hash próprio, 2FA possível |
| Segurança de dados | RLS desligado — dados salariais efetivamente públicos | Autorização centralizada no backend + auditoria |
| Ingestão | Manual via Excel | Worker automatizado |
| Performance BI | Queries on-the-fly no frontend | MVs + cache + agregações em SQL |
| Custo mensal | ~US$ 25 (Supabase Pro) | ~US$ 25–40 (Railway) + serviços auxiliares |
| Custo de desenvolvimento | — | **Alto (reescrita substancial)** |
| Vendor lock-in | Alto (RLS, Auth, Realtime) | Baixo (stack portável) |

**Veredito:** migração tecnicamente justificada, **principalmente pelos problemas de segurança da §2.2 e §2.3** — não pelo custo de infra (que vai ficar parecido). O custo real é o tempo de reescrita. Vale se o plano é crescer (mais integrações, mais usuários, mais dado sensível); não vale se o BI for ficar exatamente do tamanho que está hoje — mas aí os problemas de segurança continuam e precisam ser tratados de outra forma (ligar RLS com políticas granulares, no mínimo).

---

## 8. Próximos passos sugeridos

1. Criar projeto Railway vazio + Postgres e validar conexão via `psql`.
2. Escolher ferramenta de migration (recomendação: **Drizzle** ou **Prisma** — ambas TS-first).
3. Escolher framework de backend (recomendação: **Fastify + Drizzle + Zod** para TS, **FastAPI + SQLAlchemy** para Python).
4. Definir contrato de API (OpenAPI ou `routes.md`) cobrindo as 12 entidades.
5. Prototipar **uma** página ponta a ponta — sugestão **Editores** (simples, valida toda a cadeia) — antes de migrar o resto.
6. Migração progressiva: páginas simples primeiro, `Fechamento` por último (mais lógica).
7. Só ligar ETL automatizado depois que o básico estiver estável.
