import type { ChannelPublic } from '../../domain/entities/channel';
import type { ConversationSummary, Lead, Message } from '../../domain/entities/crm';
import type { RealtimeGateway } from '../../domain/gateways/realtime.gateway';

/**
 * Permite construir os casos de uso antes do servidor Socket.IO existir.
 * O delegate real é conectado no bootstrap do servidor HTTP.
 */
export class DelegatingRealtimeGateway implements RealtimeGateway {
  private delegate: RealtimeGateway | null = null;

  setDelegate(delegate: RealtimeGateway): void {
    this.delegate = delegate;
  }

  emitMessageNew(input: { brandId: string; conversationId: string; message: Message }): void {
    this.delegate?.emitMessageNew(input);
  }

  emitConversationUpdated(input: {
    brandId: string;
    conversationId: string;
    conversation?: ConversationSummary | null;
  }): void {
    this.delegate?.emitConversationUpdated(input);
  }

  emitLeadUpdated(input: { brandId: string; lead: Lead }): void {
    this.delegate?.emitLeadUpdated(input);
  }

  emitChannelUpdated(input: { brandId: string; channel: ChannelPublic }): void {
    this.delegate?.emitChannelUpdated(input);
  }
}
