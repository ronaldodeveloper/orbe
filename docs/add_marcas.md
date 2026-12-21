# Como adicionar, atualizar ou remover uma marca no Orbe

> Guia operacional para administradores do sistema.  
> **Permissão necessária:** perfil `SUPER_ADMIN` (Super Administrador).

---

## 1. Quem pode gerenciar marcas

| Ação | SUPER_ADMIN | MANAGER | SDR | AGENT | PARTNER |
| --- | :-: | :-: | :-: | :-: | :-: |
| Criar marca | ✅ | ❌ | ❌ | ❌ | ❌ |
| Editar marca (nome, slug, paleta, status) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Pausar / reativar marca | ✅ | ❌ | ❌ | ❌ | ❌ |
| Excluir marca definitivamente | ❌ | ❌ | ❌ | ❌ | ❌ |
| Configurar agente de IA da marca | ✅ | ✅ | 👁️ somente leitura | 👁️ somente leitura | ❌ |
| Alterar status dos canais WhatsApp | ✅ | 👁️ somente leitura | 👁️ somente leitura | 👁️ somente leitura | ❌ |

- O menu **Marcas & Theming** só aparece para quem é `SUPER_ADMIN`.
- Se outro perfil tentar acessar `/brands` ou chamar a API diretamente, o servidor bloqueia com erro `403` (“Seu perfil não tem permissão para executar esta ação.”).
- Todas as criações e alterações de marca ficam registradas na **trilha de auditoria** (`BRAND_CREATED` e `BRAND_UPDATED`).

---

## 2. Antes de começar

1. Tenha em mãos o e-mail e a senha de uma conta com perfil `SUPER_ADMIN`.
   - Nos dados de demonstração: `admin@orbe.crm`.
2. Acesse o sistema pela URL do frontend e faça login.
3. Confirme que o menu lateral exibe a seção **Administração → Marcas & Theming**.

---

## 3. Adicionar uma nova marca

1. No menu lateral, clique em **Marcas & Theming** (rota `/brands`).
2. No canto superior direito da página, clique em **Nova marca**.
3. No modal **Nova marca**, preencha os dados:

   | Campo | Obrigatório | O que informar |
   | --- | :-: | --- |
   | **Nome da marca** | Sim | Nome exibido no sistema. De 2 a 80 caracteres. Ex.: `Aurora Viagens`. |
   | **Slug** | Não | Identificador usado em links e no Modo Foco. Apenas letras minúsculas, números e hífens (ex.: `aurora-viagens`), até 48 caracteres. Se ficar vazio, é gerado automaticamente a partir do nome. |
   | **Cor primária** | Sim | Cor hexadecimal no formato `#RRGGBB`. Define botões, bolhas, realces e o tema do Modo Foco. |
   | **Cor secundária** | Sim | Cor hexadecimal no formato `#RRGGBB`. Se não for alterada, acompanha a primária. |

   - Você pode clicar em uma das **paletas sugeridas** (Esmeralda, Índigo, Céu, Laranja, Violeta, Rosa, Turquesa, Âmbar) ou escolher as cores manualmente pelo seletor/código hexadecimal.
   - O bloco de **pré-visualização** mostra como o tema ficará aplicado. O indicador de contraste avisa se o texto sobre a cor primária será claro ou escuro.

4. **Campos personalizados da ficha (opcional)** — disponível **apenas na criação** da marca:
   - Clique em **Adicionar campo** para criar campos extras na ficha de contato desta marca (máximo de 40).
   - Para cada campo, informe:
     - **Rótulo:** nome exibido no formulário (ex.: `Plano de interesse`).
     - **Chave:** identificador usado pela API, apenas letras minúsculas, números e `_` (ex.: `plano_interesse`). Se vazio, é gerada a partir do rótulo. Não pode repetir e não pode usar as chaves reservadas de endereço: `cep`, `endereco`, `numero`, `complemento`, `bairro`, `cidade`, `estado`.
     - **Tipo:** Texto curto, Texto longo, Seleção, Data ou Número.
     - **Opções:** obrigatório apenas para o tipo **Seleção**; informe as opções separadas por vírgula (ex.: `Essencial, Performance, Enterprise`).
     - **Placeholder:** texto de ajuda dentro do campo (opcional).
     - **Campo obrigatório na ficha:** marque se o preenchimento for obrigatório.
   - Para remover um campo antes de salvar, clique no ícone de lixeira do campo.

   > **Atenção:** os campos personalizados não podem ser adicionados ou editados depois que a marca é criada. Planeje-os com antecedência.

5. Clique em **Criar marca**.
6. Confirme o retorno:
   - Aparece a mensagem de sucesso **“Marca criada”** e a nova marca entra na grade da página.
   - A marca é criada **ativa**, com o **Funil Comercial** padrão (com as etapas iniciais) e o agente de IA no modo **Copiloto**.
   - O sistema registra a ação na auditoria.

### Depois de criar

- **Modo Foco:** clique em **Modo Foco** no cartão da marca para abrir o chat/funil com a paleta dela aplicada.
- **Agente de IA:** acesse **Agentes de IA** para configurar prompt, base de conhecimento, regras de transferência e modo (Super Admin e Manager podem editar).
- **Canais WhatsApp:** a marca criada não recebe canais automaticamente. A vinculação de novos canais é feita pelo administrador técnico (cadastro/seed no banco); na tela **Canais WhatsApp** o Super Admin altera o status dos canais existentes.
- **Acesso de outros usuários:** o `SUPER_ADMIN` enxerga todas as marcas. Os demais perfis (`MANAGER`, `SDR`, `AGENT`, `PARTNER`) só enxergam as marcas vinculadas ao usuário na tabela `user_brands` (`allowed_brand_ids`). Hoje não existe tela de gestão de usuários para fazer essa vinculação — peça ao administrador técnico para associar o novo usuário/marca.

---

## 4. Atualizar uma marca existente

1. Acesse **Marcas & Theming** no menu lateral.
2. Localize o cartão da marca desejada e clique em **Editar**.
3. No modal **Editar [nome da marca]**, altere o que precisar:
   - **Nome da marca**
   - **Slug** (não pode repetir o slug de outra marca)
   - **Cor primária** e **Cor secundária**
   - **Marca ativa:** use o interruptor para ativar ou pausar a marca
4. Clique em **Salvar alterações**.
5. Confirme a mensagem **“Marca atualizada”**. As novas cores passam a valer imediatamente no tema do app e no Modo Foco.

> **Observação:** a edição da marca não altera campos personalizados (definidos só na criação) nem a configuração de IA. Para IA, use a página **Agentes de IA**.

### Atualização rápida de status (pausar / reativar)

- Para pausar: no cartão de uma marca **Ativa**, clique em **Pausar** e confirme em **Pausar marca**.
- Para reativar: no cartão de uma marca **Pausada**, clique em **Ativar**.

---

## 5. Remover uma marca

> **Importante:** o sistema **não possui exclusão definitiva** de marca pela interface nem pela API.  
> “Remover” uma marca significa **pausá-la** (marcá-la como inativa). O histórico de conversas, leads, canais, funil e configurações é preservado.

### Pausar (equivale a remover da operação)

1. Acesse **Marcas & Theming**.
2. No cartão da marca ativa, clique em **Pausar**.
3. Leia a confirmação e clique em **Pausar marca**.
4. A marca passa a exibir o status **Pausada** na listagem, continua com o histórico preservado e pode ser reativada quando quiser.

### Reativar uma marca pausada

1. Localize o cartão da marca com status **Pausada**.
2. Clique em **Ativar**. A marca volta a ficar ativa na operação.

### Exclusão definitiva

Se for realmente necessário apagar os dados da marca do banco (situação excepcional), isso deve ser feito por um administrador técnico diretamente no banco de dados, com backup prévio — não há botão nem rota para isso no sistema.

---

## 6. Referência técnica (API)

Todas as rotas ficam em `https://SEU-BACKEND/api/brands` e exigem token JWT de um usuário `SUPER_ADMIN`.

| Ação | Método e rota | Observações |
| --- | --- | --- |
| Listar marcas visíveis | `GET /api/brands` | `SUPER_ADMIN` recebe todas; demais perfis recebem apenas as vinculadas. |
| Criar marca | `POST /api/brands` | Exige `SUPER_ADMIN`. Body mínimo: `{ "name", "primary" }`. Opcionais: `slug`, `secondary`, `customFields`, `aiConfig`. Retorna `201`. |
| Atualizar marca | `PATCH /api/brands/:id` | Exige `SUPER_ADMIN`. Campos aceitos: `name`, `slug`, `primary`, `secondary`, `isActive`, `logoUrl`. Retorna `200`. |
| Configurar IA | `PUT /api/brands/:id/ai-config` | Exige `SUPER_ADMIN` ou `MANAGER`. |

### Exemplo de criação

```bash
curl -X POST "https://SEU-BACKEND/api/brands" \
  -H "Authorization: Bearer SEU_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Aurora Viagens",
    "slug": "aurora-viagens",
    "primary": "#0EA5E9",
    "secondary": "#1D4ED8"
  }'
```

### Principais erros

| Código | Mensagem comum | Causa / solução |
| --- | --- | --- |
| `400` | “O nome da marca precisa de ao menos 2 caracteres.” | Ajuste o nome. |
| `400` | “Use uma cor hexadecimal no formato #RRGGBB.” | Cor inválida; use `#` + 6 dígitos hexadecimais. |
| `400` | “O slug deve conter apenas letras minúsculas, números e hífens.” | Corrija o slug (ex.: `minha-marca`). |
| `401` | Sessão expirada / não autenticado | Faça login novamente. |
| `403` | “Seu perfil não tem permissão para executar esta ação.” | O usuário não é `SUPER_ADMIN`. |
| `409` | “Já existe uma marca com este slug.” | Escolha outro slug. |
| `404` | “Marca não encontrada.” | A marca não existe ou foi removida do banco. |

---

## 7. Checklist rápido

- [ ] Entrei com um usuário `SUPER_ADMIN`.
- [ ] Acessei **Marcas & Theming** pelo menu.
- [ ] Preenchi nome, cores e (se necessário) campos personalizados.
- [ ] Confirmei a mensagem de sucesso e a marca apareceu na listagem.
- [ ] Configurei o agente de IA em **Agentes de IA**.
- [ ] Solicitei ao administrador técnico a vinculação de canais e de usuários à nova marca, se aplicável.
- [ ] Para “remover”, pausei a marca e confirmei o status **Pausada**.
