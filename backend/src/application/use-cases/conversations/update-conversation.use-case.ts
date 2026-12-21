import type { AiMode } from '../../../domain/entities/brand';
import type { ConversationStatus, ConversationSummary } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { ConversationPatch, ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { UserRepository } from '../../../domain/repositories/user.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export interface UpdateConversationDto {
  assignedUserId?: string | null;
  status?: ConversationStatus;
  aiMode?: AiMode;
}

export class UpdateConversationUseCase {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly userRepository: UserRepository,
    private readonly leadRepository: LeadRepository,
    private readonly realtime: RealtimeGateway,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(
    ctx: AccessContext,
    conversationId: string,
    input: UpdateConversationDto,
    ip?: string,
  ): Promise<ConversationSummary> {
    const conversation = await this.conversationRepository.findDetailById(conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    assertBrandInternalAccess(ctx, conversation.brandId);

    const patch: ConversationPatch = {};
    let transferredTo: { id: string; name: string } | null = null;

    if (input.assignedUserId !== undefined) {
      if (input.assignedUserId !== null) {
        const target = await this.userRepository.findById(input.assignedUserId);
        if (!target || !target.isActive || target.role === 'PARTNER') {
          throw new ValidationError('Atendente inválido para transferência.');
        }
        const canReceive = target.role === 'SUPER_ADMIN' || target.brandIds.includes(conversation.brandId);
        if (!canReceive) {
          throw new ValidationError('O atendente escolhido não tem acesso a esta marca.');
        }
        transferredTo = { id: target.id, name: target.name };
      }
      patch.assignedUserId = input.assignedUserId;
    }

    if (input.status !== undefined) patch.status = input.status;
    if (input.aiMode !== undefined) patch.aiMode = input.aiMode;

    const updated = await this.conversationRepository.updateConversation(
      conversation.id,
      conversation.brandId,
      patch,
    );
    if (!updated) throw new NotFoundError('Conversa não encontrada.');

    if (patch.assignedUserId !== undefined && conversation.leadId) {
      await this.leadRepository.updateLead(conversation.leadId, { assignedUserId: patch.assignedUserId });
      await this.leadRepository.addEvent({
        brandId: conversation.brandId,
        leadId: conversation.leadId,
        conversationId: conversation.id,
        userId: ctx.userId,
        eventType: 'ASSIGNED',
        description: transferredTo
          ? `Atendimento transferido para ${transferredTo.name}`
          : 'Atendimento devolvido para a fila geral',
        payload: { assignedUserId: patch.assignedUserId },
      });
    }

    if (patch.status === 'CLOSED' && conversation.leadId) {
      await this.leadRepository.addEvent({
        brandId: conversation.brandId,
        leadId: conversation.leadId,
        conversationId: conversation.id,
        userId: ctx.userId,
        eventType: 'CONVERSATION_CLOSED',
        description: 'Atendimento encerrado com registro de protocolo',
        payload: { protocol: `ORB-${conversation.id.slice(0, 8).toUpperCase()}` },
      });
    }

    this.realtime.emitConversationUpdated({
      brandId: conversation.brandId,
      conversationId: conversation.id,
      conversation: updated,
    });

    const action =
      patch.assignedUserId !== undefined
        ? patch.assignedUserId
          ? 'CONVERSATION_TRANSFERRED'
          : 'CONVERSATION_RETURNED_TO_QUEUE'
        : patch.status === 'CLOSED'
          ? 'CONVERSATION_CLOSED'
          : 'CONVERSATION_UPDATED';

    await this.auditRepository.record({
      brandId: conversation.brandId,
      userId: ctx.userId,
      action,
      entityType: 'conversation',
      entityId: conversation.id,
      payload: {
        ...(patch.assignedUserId !== undefined ? { assignedUserId: patch.assignedUserId } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.aiMode !== undefined ? { aiMode: patch.aiMode } : {}),
      },
      ip,
    });

    return updated;
  }
}
