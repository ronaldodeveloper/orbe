import type {
  AiMode,
  ConversationStatus,
  ConversationSummary,
  Message,
  MessageType,
  Workspace,
} from '@/types';
import { apiFetch } from './api';

export interface SendMessageInput {
  body?: string;
  isInternalNote?: boolean;
  messageType?: MessageType;
  mediaUrl?: string | null;
}

export interface UpdateConversationInput {
  assignedUserId?: string | null;
  status?: ConversationStatus;
  aiMode?: AiMode;
}

export const conversationsService = {
  async list(brandId?: string): Promise<ConversationSummary[]> {
    const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : '';
    const payload = await apiFetch<{ conversations: ConversationSummary[] }>(`/conversations${query}`);
    return payload.conversations;
  },

  async getWorkspace(id: string): Promise<Workspace> {
    return apiFetch<Workspace>(`/conversations/${id}`);
  },

  async sendMessage(id: string, input: SendMessageInput): Promise<Message> {
    const payload = await apiFetch<{ message: Message }>(`/conversations/${id}/messages`, {
      method: 'POST',
      body: input,
    });
    return payload.message;
  },

  async update(id: string, input: UpdateConversationInput): Promise<ConversationSummary> {
    const payload = await apiFetch<{ conversation: ConversationSummary }>(`/conversations/${id}`, {
      method: 'PATCH',
      body: input,
    });
    return payload.conversation;
  },

  async markRead(id: string): Promise<void> {
    await apiFetch<{ conversationId: string; unreadCount: number }>(`/conversations/${id}/read`, { method: 'POST' });
  },
};
