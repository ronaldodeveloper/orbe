import type { ConversationSummary } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import type { ConversationFilter, ConversationRepository } from '../../../domain/repositories/conversation.repository';
import { assertBrandInternalAccess, assertInternal } from '../../services/access';

export class ListConversationsUseCase {
  constructor(private readonly conversationRepository: ConversationRepository) {}

  async execute(
    ctx: AccessContext,
    input: { brandId?: string; statuses?: ConversationFilter['statuses'] } = {},
  ): Promise<ConversationSummary[]> {
    assertInternal(ctx);
    if (input.brandId) assertBrandInternalAccess(ctx, input.brandId);

    return this.conversationRepository.listSummaries(ctx.brandIds, {
      brandId: input.brandId,
      statuses: input.statuses,
    });
  }
}
