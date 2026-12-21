import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export class MarkConversationReadUseCase {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly realtime: RealtimeGateway,
  ) {}

  async execute(ctx: AccessContext, conversationId: string): Promise<{ unreadCount: number }> {
    const conversation = await this.conversationRepository.findSummaryById(conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    assertBrandInternalAccess(ctx, conversation.brandId);

    if (conversation.unreadCount > 0) {
      await this.conversationRepository.markRead(conversation.id, conversation.brandId);
      const updated = await this.conversationRepository.findSummaryById(conversation.id);
      this.realtime.emitConversationUpdated({
        brandId: conversation.brandId,
        conversationId: conversation.id,
        conversation: updated,
      });
    }

    return { unreadCount: 0 };
  }
}
