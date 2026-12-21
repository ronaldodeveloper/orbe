import type { ChannelPublic } from '../entities/channel';
import type { ConversationSummary, Lead, Message } from '../entities/crm';

export interface RealtimeGateway {
  emitMessageNew(input: { brandId: string; conversationId: string; message: Message }): void;
  emitConversationUpdated(input: { brandId: string; conversationId: string; conversation?: ConversationSummary | null }): void;
  emitLeadUpdated(input: { brandId: string; lead: Lead }): void;
  emitChannelUpdated(input: { brandId: string; channel: ChannelPublic }): void;
}
