# Orbe · CRM & SDR multi-marca

Plataforma web de **CRM + atendimento SDR** para operações com várias marcas e vários números de WhatsApp ao mesmo tempo. Cada marca tem paleta, campos de ficha, canais, funil e agente de IA próprios — com isolamento rígido de dados no servidor.

> **Orbe** é a marca orbital: a Torre de Controle mostra as marcas em colunas, como satélites em órbita, e o **Modo Foco** veste a interface com a cor da marca em operação.

---

## Sumário

- [O que está pronto](#o-que-está-pronto)
- [Stack](#stack)
- [Como rodar](#como-rodar)
- [Credenciais de demonstração](#credenciais-de-demonstração)
- [Mapa de telas](#mapa-de-telas)
- [Arquitetura](#arquitetura)
- [Papéis e permissões](#papéis-e-permissões)
- [Multi-marca e Modo Foco](#multi-marca-e-modo-foco)
- [API](#api)
- [Tempo real](#tempo-real)
- [Integrações externas](#integrações-externas)
- [Webhooks do WhatsApp](#webhooks-do-whatsapp)
- [Segurança](#segurança)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Scripts](#scripts)
- [Estrutura de pastas](#estrutura-de-pastas)

---

## O que está pronto

| Módulo | Destaques |
| --- | --- |
| **Torre de Controle** | Quatro colunas por marca, saúde dos canais, contadores de não lidas, filtros (todas / não lidas / meus / aguardando IA) e atualização em tempo real. |
| **Workspace de chat** | Lista de conversas da marca, thread com bolhas, mídia, notas internas, respostas rápidas, sugestão de IA, transferência de responsável, encerramento e ficha contextual em 360°. |
| **Ficha contextual** | Andamento, etapa do funil, valor, responsável, dados do contato, campos personalizados da marca, endereço via ViaCEP, tags, tarefas e timeline de eventos. |
| **Pipelines** | Kanban por marca com drag-and-drop, atalho “Mover para…”, drawer do lead, criação de lead, motivo obrigatório de perda, KPIs do funil e atualização em tempo real. |
| **Contatos** | Busca server-side com debounce, filtros por marca, KPIs, tabela e drawer de edição com campos dinâmicos, tags e ViaCEP. |
| **Canais WhatsApp** | Status por número (conectado / conectando / desconectado / erro), modo sandbox ou produção, provedor, ID externo mascarado e ações restritas a Super Admin. |
| **Agentes de IA** | Modo **Automático / Copiloto / Desligado**, tom de voz, prompt do sistema, base de conhecimento e regras de transferência — com fallback de playbook local quando não há provedor configurado. |
| **Relatórios** | KPIs, funil por etapa, volume dos últimos 7 dias, comparativo por marca, desempenho por atendente, motivos de perda e trilha de auditoria (Super Admin / Gestor). |
| **Marcas & Theming** | Criação e edição de marcas com paleta, pré-visualização do tema, construtor de campos personalizados, pausa/reativação e cálculo automático de contraste. |
| **Portal do parceiro** | Acesso restrito a uma marca e aos próprios leads, com KPIs, busca, filtro por status e acompanhamento das indicações. |
| **Plataforma** | Tema claro/escuro persistido, layout responsivo, toasts, estados de carregamento/erro/vazio, RBAC e auditoria imutável. |

---

## Stack

**Backend**
- Node.js 22+ (testado em Node 26)
- TypeScript strict, Express 5
- PostgreSQL via `pg` (queries parametrizadas, sem ORM)
- Zod para validação de entrada
- JWT de acesso curto + refresh rotativo em cookie HttpOnly
- Socket.IO (salas por `brand_id` e `user_id`)
- Helmet, CORS com credenciais, rate limit, `bcryptjs`, `multer`

**Frontend**
- Next.js 16 (App Router) + React 19
- TypeScript strict
- Tailwind CSS 4 + Sass (design system próprio em `src/styles`)
- `lucide-react`, `socket.io-client`
- Fontes locais via `@fontsource` (Manrope, Instrument Serif, JetBrains Mono)

**Banco**
- PostgreSQL gerenciado (compatível com Aiven): migrations SQL versionadas + seed determinístico.

---

## Como rodar

### Pré-requisitos

- Node.js 22 ou superior
- PostgreSQL acessível (local ou gerenciado)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # preencha DATABASE_URL, segredos JWT etc.
npm run db:setup          # migrations + seed
npm run dev               # http://localhost:3333
```

Para produção:

```bash
npm run build
npm start
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:3333/api
npm run dev                  # http://localhost:3000
```

Produção:

```bash
npm run build
npm start
```

> O backend precisa estar no ar antes de abrir o app. O frontend usa `NEXT_PUBLIC_API_URL` para chamar a API e o Socket.IO.

### 3. Verificação rápida

```bash
curl http://localhost:3333/api/health
```

Resposta esperada: `{"status":"ok","database":"connected",...}`.

---

## Credenciais de demonstração

Senha de todos os perfis: **`Orbe@2026`**

| E-mail | Papel | Pessoa | Escopo |
| --- | --- | --- | --- |
| `admin@orbe.crm` | `SUPER_ADMIN` | Marina Costa | Todas as marcas, canais, marcas e auditoria |
| `gestor@orbe.crm` | `MANAGER` | Rafael Lima | Todas as marcas, IA, relatórios e auditoria |
| `sdr@orbe.crm` | `SDR` | Júlia Nunes | Operação comercial das marcas permitidas |
| `atendente@orbe.crm` | `AGENT` | Lucas Prado | Atendimento das marcas permitidas |
| `parceiro@orbe.crm` | `PARTNER` | Carlos Mendes | Apenas a marca **Imobiliária** e seus próprios leads |

Marcas do seed: **Cefas** (esmeralda), **Imobiliária** (índigo), **Zen Seguros** (azul) e **21 Go** (laranja).

---

## Mapa de telas

| Rota | Descrição |
| --- | --- |
| `/login` | Login com seleção rápida dos perfis demo. |
| `/control-tower` | Torre de Controle em 4 colunas por marca, com canais, filtros e conversas ao vivo. |
| `/brands/[slug]/chat` | Redireciona para a primeira conversa da marca (ou para a Torre). |
| `/brands/[slug]/chat/[conversationId]` | Workspace completo: lista, thread e ficha contextual. Aplica o Modo Foco. |
| `/pipelines?brand=slug` | Funil Kanban da marca com drawer e modais de lead. |
| `/contacts?brand=slug&search=` | Base de contatos com busca, KPIs e ficha editável. |
| `/channels?brand=slug` | Saúde dos canais WhatsApp por marca; ações de Super Admin. |
| `/ai-agents?brand=slug` | Configuração do agente de IA por marca. |
| `/reports?brand=slug` | Indicadores consolidados ou por marca, com auditoria. |
| `/brands` | Administração de marcas (somente `SUPER_ADMIN`). |
| `/portal` | Portal do parceiro (somente `PARTNER`). |

---

## Arquitetura

### Backend — Clean Architecture

```
backend/src
├── domain/            # entidades, erros, contratos de repositórios e gateways
├── application/       # casos de uso, DTOs e serviços de aplicação
├── infrastructure/    # Postgres, JWT/bcrypt, WhatsApp, IA, ViaCEP, uploads, Socket.IO
├── presentation/      # controllers, rotas, middlewares, schemas Zod, container
├── config/            # leitura e validação de ambiente
└── types/             # tipos compartilhados
```

- **Regra de dependência:** `presentation → application → domain`; a infraestrutura implementa os contratos do domínio e é injetada no `container`.
- **Erros padronizados:** `{ "error": { "code", "message", "details?" } }`.
- **DTOs em camelCase**, entidades nunca vazam direto para o HTTP.
- **Queries sempre parametrizadas**; nenhuma string SQL recebe entrada de usuário.

### Frontend — App Router

```
frontend/src
├── app/               # rotas (login, dashboard e páginas por marca)
├── components/        # ui, layout, sidebar, chat, kanban, contacts, brands, providers
├── hooks/             # auth, toast, socket, focus-brand, etc.
├── lib/               # formatadores, labels, permissões, tema por marca
├── services/          # clientes HTTP tipados por domínio
├── styles/            # design system em Sass + camadas Tailwind
└── types/             # contratos da API
```

- `AppShell` valida sessão e perfil, aplica guards e monta o layout autenticado.
- `SocketProvider` mantém uma conexão autenticada; `FocusBrandProvider` controla o Modo Foco.
- Serviços por domínio (`auth`, `brands`, `channels`, `conversations`, `crm`, `reports`, `integrations`) concentram o contrato com a API.

### Banco de dados

- Migration inicial em `backend/src/infrastructure/database/migrations/001_initial_schema.sql`.
- Índices por `brand_id`, busca de contatos, mensagens por conversa e unicidade idempotente de mensagens externas.
- Seed idempotente com UUIDs determinísticos: `TRUNCATE ... CASCADE` e recriação dos dados demo.

---

## Papéis e permissões

| Capacidade | `SUPER_ADMIN` | `MANAGER` | `SDR` | `AGENT` | `PARTNER` |
| --- | :-: | :-: | :-: | :-: | :-: |
| Ver marcas permitidas | ✅ | ✅ | ✅ | ✅ | só a própria |
| Torre, chat, pipelines e contatos | ✅ | ✅ | ✅ | ✅ | ❌ |
| Configurar agente de IA | ✅ | ✅ | leitura | leitura | ❌ |
| Criar/editar/pausar marcas | ✅ | ❌ | ❌ | ❌ | ❌ |
| Alterar status de canais | ✅ | ❌ | leitura | leitura | ❌ |
| Relatórios | ✅ | ✅ | ✅ | ✅ | ❌ |
| Trilha de auditoria | ✅ | ✅ | ❌ | ❌ | ❌ |
| Portal do parceiro | ❌ | ❌ | ❌ | ❌ | ✅ |

O backend valida **papel + `allowed_brand_ids`** em cada requisição; o frontend apenas reflete essas regras (nunca é a única barreira). O parceiro vê somente leads em que ele é o responsável/indicador, dentro da única marca vinculada.

---

## Multi-marca e Modo Foco

- Cada marca possui `theme.primary` e `theme.secondary`. O frontend deriva `--brand-primary`, `--brand-primary-hover`, `--brand-soft`, `--brand-border`, `--brand-text` etc. via `brandStyle()`.
- O **Modo Foco** aplica `data-brand` e as variáveis de cor apenas no `.app-frame`; a sidebar permanece neutra para reforçar o contexto.
- O contraste do texto sobre a cor primária é calculado automaticamente (`readableInk`), evitando botões ilegíveis.
- Tema claro/escuro é independente do Modo Foco, persistido em `localStorage` (`orbe-theme`) e aplicado antes da hidratação para evitar flash.
- WebSocket usa salas por marca e por usuário; eventos de uma marca nunca chegam a quem não tem acesso a ela.

---

## API

Prefixo: `/api`. Autenticação: `Authorization: Bearer <accessToken>`.

### Autenticação
| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/auth/login` | Login; retorna `accessToken` + `user` e grava o refresh em cookie HttpOnly. |
| `POST` | `/auth/refresh` | Rotaciona o refresh token e emite novo access token. |
| `POST` | `/auth/logout` | Revoga o refresh e limpa o cookie. |
| `GET` | `/auth/me` | Perfil autenticado. |

### Marcas e canais
| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/brands` | Marcas permitidas ao usuário. |
| `POST` | `/brands` | Cria marca (`SUPER_ADMIN`). |
| `PATCH` | `/brands/:id` | Nome, slug, paleta, status, logo (`SUPER_ADMIN`). |
| `PUT` | `/brands/:id/ai-config` | Configuração de IA (`SUPER_ADMIN` / `MANAGER`). |
| `GET` | `/channels?brandId=` | Canais das marcas permitidas. |
| `PATCH` | `/channels/:id/status` | Altera status do canal (`SUPER_ADMIN`). |

### Conversas e mensagens
| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/conversations?brandId=` | Lista conversas da marca. |
| `GET` | `/conversations/:id` | Workspace: conversa, mensagens, tarefas, eventos, respostas rápidas e time. |
| `POST` | `/conversations/:id/messages` | Envia mensagem, nota interna ou anexo. |
| `PATCH` | `/conversations/:id` | Status, responsável, IA da conversa. |
| `POST` | `/conversations/:id/read` | Marca como lida. |

### CRM
| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/pipelines?brandId=` | Etapas + leads do funil. |
| `POST` | `/leads` | Cria lead. |
| `PATCH` | `/leads/:id` | Move etapa, edita valor, responsável e dados. Perda exige `lossReason`. |
| `GET` | `/contacts?brandId=&search=` | Base de contatos com busca. |
| `PATCH` | `/contacts/:id` | Atualiza contato e faz merge de `customData`. |
| `POST` | `/tasks` | Cria tarefa para um lead. |
| `PATCH` | `/tasks/:id` | Conclui/reabre tarefa. |

### Inteligência, relatórios e integrações
| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/ai/suggest/:conversationId` | Sugestão de resposta (409 quando a IA está desligada). |
| `GET` | `/reports/summary?brandId=` | KPIs, funil, volume, marcas, atendentes e perdas. |
| `GET` | `/audit-logs?brandId=&limit=` | Trilha de auditoria (`SUPER_ADMIN` / `MANAGER`). |
| `GET` | `/integrations/cep/:cep` | Consulta de CEP via ViaCEP. |
| `POST` | `/uploads` | Upload multipart (`file`) com allowlist e limite de 10 MB. |
| `GET` | `/portal/overview` | Visão do parceiro (`PARTNER`). |
| `GET` | `/health` | Saúde da API e do banco. |

---

## Tempo real

Eventos emitidos pelo servidor (Socket.IO):

| Evento | Payload |
| --- | --- |
| `message:new` | `{ brandId, conversationId, message }` |
| `conversation:updated` | `{ brandId, conversationId, conversation? }` |
| `lead:updated` | `{ brandId, lead }` |
| `channel:updated` | `{ brandId, channel }` |

As salas são montadas por `brand_id` e `user_id` no handshake autenticado; cada cliente só recebe eventos das marcas às quais tem acesso.

---

## Integrações externas

### WhatsApp
- **Meta WhatsApp Cloud API**: envio real quando `META_ACCESS_TOKEN` está configurado e o canal possui `externalPhoneNumberId` (o ID do número fica no cadastro do canal, não no ambiente).
- **Gateway alternativo** (Evolution/Baileys/Z-API self-hosted): `WHATSAPP_GATEWAY_URL` + `WHATSAPP_GATEWAY_API_KEY`.
- **Sandbox**: sem credenciais, o envio é simulado (`sim_<uuid>`) e o canal aparece como `SANDBOX`. Ideal para demonstração e QA.

### IA
- Provedor compatível com OpenAI via `AI_API_KEY`, `AI_BASE_URL` e `AI_MODEL` (opcional).
- Sem provedor, o Orbe usa um **playbook local** baseado no prompt, na base de conhecimento e no tom da marca — o produto continua funcional.
- Nenhuma chave de IA ou WhatsApp é exposta ao frontend.

### ViaCEP
- Consulta feita pelo backend em `GET /integrations/cep/:cep`, com tratamento de erro e preenchimento de endereço na ficha do contato.

### Uploads
- `multer` em memória, allowlist de mimetypes + verificação de magic bytes, limite de 10 MB e nome UUID em `backend/uploads/`.
- Arquivos servidos com `X-Content-Type-Options: nosniff`.

---

## Webhooks do WhatsApp

| Método | Rota | Uso |
| --- | --- | --- |
| `GET` | `/api/webhooks/whatsapp` | Handshake de verificação da Meta (`hub.challenge`). |
| `POST` | `/api/webhooks/whatsapp` | Eventos da Meta Cloud API (assinatura `X-Hub-Signature-256`). |
| `POST` | `/api/webhooks/whatsapp/:channelId` | Eventos de gateways por instância (segredo compartilhado por canal). |

- **Idempotência:** índice único `(brand_id, external_message_id)` garante que o mesmo evento não crie mensagens duplicadas; repetições respondem `status: "duplicate"`.
- Mensagens recebidas atualizam conversa, contador de não lidas, lead e timeline, e são emitidas via Socket.IO.
- Configure a URL pública do backend no painel da Meta/gateway e o `WEBHOOK_VERIFY_TOKEN` correspondente.

---

## Segurança

- **Senhas** com `bcryptjs`; hash dummy no login para evitar enumeração por tempo de resposta.
- **Access token curto** (JWT) + **refresh rotativo** em cookie `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`.
- **Rate limit** agressivo em `/auth/*` e global na API.
- **Helmet** com CSP desativada apenas para o app (API sem HTML), CORS restrito a `CORS_ORIGIN`.
- **RBAC** centralizado por papel e marcas permitidas; parceiro só acessa os próprios leads.
- **Isolamento por marca** em todas as queries e eventos de tempo real.
- **Auditoria imutável** para login, mensagens, mudanças de etapa, configuração de IA e status de canais.
- **Uploads** com allowlist, limite de tamanho, verificação de assinatura de arquivo e nome aleatório.
- Segredos apenas no `.env` do backend; o frontend recebe somente `NEXT_PUBLIC_API_URL`.

---

## Variáveis de ambiente

### Backend (`backend/.env`)

| Variável | Obrigatória | Descrição |
| --- | :-: | --- |
| `NODE_ENV` | — | `development` / `production` |
| `PORT` | — | Porta HTTP (padrão `3333`) |
| `CORS_ORIGIN` | — | Origens permitidas, separadas por vírgula |
| `PUBLIC_API_URL` | — | URL pública da API (links e webhooks) |
| `DATABASE_URL` | ✅ | String de conexão PostgreSQL |
| `DB_SSL` | — | `require` (padrão, bancos gerenciados), `verify-full` ou `disable` |
| `JWT_ACCESS_SECRET` | ✅ | Segredo do access token |
| `JWT_REFRESH_SECRET` | ✅ | Segredo do refresh token |
| `ACCESS_TOKEN_TTL` | — | Ex.: `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | — | Ex.: `7` |
| `COOKIE_DOMAIN` | — | Domínio do cookie de refresh |
| `WEBHOOK_VERIFY_TOKEN` | — | Token de verificação da Meta |
| `META_APP_SECRET` | — | Validação da assinatura do webhook |
| `META_ACCESS_TOKEN` | — | Envio real pela Cloud API |
| `META_GRAPH_API_VERSION` | — | Versão da Graph API |
| `WHATSAPP_GATEWAY_URL` | — | URL do gateway alternativo |
| `WHATSAPP_GATEWAY_API_KEY` | — | Chave do gateway |
| `AI_API_KEY` | — | Chave do provedor de IA |
| `AI_BASE_URL` | — | Base URL compatível com OpenAI |
| `AI_MODEL` | — | Modelo de IA |
| `UPLOAD_DIR` | — | Pasta de uploads (padrão `uploads`) |

> Para Aiven e afins, remova `sslmode` da URL e use `DB_SSL=require` — o pool aplica `ssl: { rejectUnauthorized: false }`.

### Frontend (`frontend/.env.local`)

| Variável | Descrição |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | URL da API, ex.: `http://localhost:3333/api` |

---

## Scripts

### Backend

| Comando | Descrição |
| --- | --- |
| `npm run dev` | API com reload (`tsx watch`) |
| `npm run build` | Compila TypeScript para `dist/` |
| `npm start` | Executa o build |
| `npm run typecheck` | Checagem de tipos sem emitir |
| `npm run db:migrate` | Aplica migrations |
| `npm run db:seed` | Recria os dados demo |
| `npm run db:setup` | `migrate` + `seed` |

### Frontend

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Next.js em `http://localhost:3000` |
| `npm run build` | Build de produção |
| `npm start` | Servidor de produção |
| `npm run typecheck` | Checagem de tipos |

---

## Estrutura de pastas

```
crm/
├── backend/
│   ├── src/
│   │   ├── application/      # casos de uso e DTOs
│   │   ├── config/           # ambiente
│   │   ├── domain/           # entidades, erros, contratos
│   │   ├── infrastructure/   # Postgres, segurança, gateways, uploads, realtime
│   │   ├── presentation/     # HTTP, rotas, controllers, middlewares, schemas
│   │   └── types/
│   ├── uploads/              # arquivos enviados (runtime)
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/              # rotas Next.js
│   │   ├── components/       # UI, layout, chat, kanban, contatos, marcas
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── services/
│   │   ├── styles/           # Sass + Tailwind
│   │   └── types/
│   └── package.json
├── docs/
│   ├── analise-requisitos-v1.md
│   └── description.md
└── README.md
```

---

## Solução de problemas

- **Porta em uso:** encerre o processo que ocupa `3000`/`3333` ou ajuste `PORT` (backend) e `next dev -p` (frontend).
- **`next dev` com `EPERM: operation not permitted, rename ... .next\dev\...` no Windows:** algum processo (antivírus, indexador ou uma instância antiga do Next) está segurando os arquivos de manifesto. Pare todas as instâncias do Next, apague a pasta `.next` e suba de novo. Se persistir, use o modo de produção (`npm run build && npm start`) ou exclua a pasta do projeto da varredura em tempo real do antivírus.
- **Login falha após trocar o banco:** rode `npm run db:setup` para recriar o schema e os usuários demo.
- **Webhook não recebe eventos:** confirme que a URL pública aponta para o backend (`PUBLIC_API_URL`) e que `WEBHOOK_VERIFY_TOKEN` coincide com o painel da Meta/gateway.

---

## Notas de operação

- **Re-seed** apaga e recria os dados demo (`TRUNCATE ... CASCADE`). Não use em produção.
- O seed cria 4 marcas, 7 canais, 5 usuários, 20 conversas, 112 mensagens, 32 leads, tarefas, respostas rápidas, eventos e registros de auditoria.
- Em sandbox, mensagens enviadas recebem IDs simulados e não saem para o WhatsApp real.
- O portal do parceiro depende de leads atribuídos ao usuário `PARTNER`; o seed já inclui indicações para o Carlos.
- A trilha de auditoria é somente leitura na interface e não possui endpoint de exclusão.
