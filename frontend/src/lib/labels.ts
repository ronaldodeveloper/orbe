import type { AiMode, ChannelStatus, ConversationStatus, LeadStatus, Role } from '@/types';

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  MANAGER: 'Gestor',
  SDR: 'SDR',
  AGENT: 'Atendente',
  PARTNER: 'Parceiro',
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  SUPER_ADMIN: 'Acesso global: marcas, canais, IA, relatórios e auditoria.',
  MANAGER: 'Gestão das marcas atribuídas: funis, IA, relatórios e auditoria.',
  SDR: 'Pré-vendas: atende novos leads, qualifica e agenda follow-ups.',
  AGENT: 'Atendimento: conversas em andamento, ficha do cliente e tarefas.',
  PARTNER: 'Portal do parceiro: acompanha apenas as próprias indicações.',
};

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent';

export const CHANNEL_STATUS_META: Record<ChannelStatus, { label: string; tone: Tone; hint: string }> = {
  CONNECTED: { label: 'Conectado', tone: 'success', hint: 'Canal online e pronto para enviar e receber mensagens.' },
  CONNECTING: { label: 'Conectando', tone: 'warning', hint: 'Aguardando pareamento (leitura do QR Code ou validação).' },
  DISCONNECTED: { label: 'Desconectado', tone: 'danger', hint: 'Sem conexão: não é possível enviar mensagens por este número.' },
  ERROR: { label: 'Erro', tone: 'danger', hint: 'O provedor reportou um erro. Reconecte o canal.' },
};

export const AI_MODE_META: Record<AiMode, { label: string; short: string; tone: Tone; description: string }> = {
  AUTO: {
    label: 'Automático',
    short: 'IA 24h',
    tone: 'success',
    description: 'O agente virtual faz a triagem inicial sozinho, 24 horas por dia, e transfere para um humano quando necessário.',
  },
  COPILOT: {
    label: 'Copiloto',
    short: 'Copiloto',
    tone: 'info',
    description: 'A IA não responde sozinha: sugere a resposta ideal para o atendente revisar e aprovar.',
  },
  OFF: {
    label: 'Desligado',
    short: 'Sem IA',
    tone: 'neutral',
    description: 'Nenhuma sugestão ou resposta automática é gerada para esta marca.',
  },
};

export const CONVERSATION_STATUS_META: Record<ConversationStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Em atendimento', tone: 'info' },
  WAITING: { label: 'Aguardando cliente', tone: 'warning' },
  CLOSED: { label: 'Encerrada', tone: 'neutral' },
};

export const LEAD_STATUS_META: Record<LeadStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Em aberto', tone: 'info' },
  WON: { label: 'Ganho', tone: 'success' },
  LOST: { label: 'Perdido', tone: 'danger' },
};

export const PROVIDER_LABEL: Record<string, string> = {
  META_CLOUD: 'Meta Cloud API',
  EVOLUTION: 'Evolution API',
  GATEWAY: 'Gateway WhatsApp',
};

export const MESSAGE_TYPE_LABEL: Record<string, string> = {
  TEXT: 'Texto',
  IMAGE: 'Imagem',
  AUDIO: 'Áudio',
  VIDEO: 'Vídeo',
  DOCUMENT: 'Documento',
  TEMPLATE: 'Template',
};

/** Tradução de ações de auditoria para linguagem de operação. */
export const AUDIT_ACTION_LABEL: Record<string, { label: string; tone: Tone }> = {
  AUTH_LOGIN: { label: 'Login realizado', tone: 'info' },
  AUTH_LOGOUT: { label: 'Logout', tone: 'neutral' },
  BRAND_CREATED: { label: 'Marca criada', tone: 'success' },
  BRAND_UPDATED: { label: 'Marca atualizada', tone: 'info' },
  USER_CREATED: { label: 'Usuário criado', tone: 'success' },
  USER_UPDATED: { label: 'Usuário atualizado', tone: 'info' },
  USER_DEACTIVATED: { label: 'Usuário desativado', tone: 'warning' },
  USER_REACTIVATED: { label: 'Usuário reativado', tone: 'success' },
  USER_DELETED: { label: 'Usuário excluído', tone: 'danger' },
  USER_PASSWORD_RESET: { label: 'Senha redefinida', tone: 'warning' },
  AI_CONFIG_UPDATED: { label: 'IA configurada', tone: 'accent' },
  CHANNEL_STATUS_UPDATED: { label: 'Status de canal alterado', tone: 'warning' },
  MESSAGE_SENT: { label: 'Mensagem enviada', tone: 'info' },
  INTERNAL_NOTE_CREATED: { label: 'Nota interna', tone: 'warning' },
  CONVERSATION_UPDATED: { label: 'Conversa atualizada', tone: 'info' },
  CONVERSATION_TRANSFERRED: { label: 'Conversa transferida', tone: 'info' },
  CONVERSATION_CLOSED: { label: 'Conversa encerrada', tone: 'neutral' },
  CONVERSATION_REOPENED: { label: 'Conversa reaberta', tone: 'info' },
  LEAD_CREATED: { label: 'Lead criado', tone: 'success' },
  LEAD_UPDATED: { label: 'Lead atualizado', tone: 'info' },
  CONTACT_UPDATED: { label: 'Contato atualizado', tone: 'info' },
  TASK_CREATED: { label: 'Follow-up criado', tone: 'accent' },
  TASK_UPDATED: { label: 'Follow-up atualizado', tone: 'info' },
};

export function auditActionMeta(action: string): { label: string; tone: Tone } {
  return AUDIT_ACTION_LABEL[action] ?? { label: action.replace(/_/g, ' ').toLowerCase(), tone: 'neutral' };
}
