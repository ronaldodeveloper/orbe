import type { Message, MessageType } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../domain/errors/domain-error';
import type { ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { ChannelRepository } from '../../../domain/repositories/channel.repository';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import type { WhatsAppGateway } from '../../../domain/gateways/whatsapp.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export interface SendMessageDto {
  body?: string;
  isInternalNote?: boolean;
  messageType?: MessageType;
  mediaUrl?: string | null;
}

export class SendMessageUseCase {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly channelRepository: ChannelRepository,
    private readonly leadRepository: LeadRepository,
    private readonly whatsappGateway: WhatsAppGateway,
    private readonly realtime: RealtimeGateway,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(
    ctx: AccessContext,
    conversationId: string,
    input: SendMessageDto,
    ip?: string,
  ): Promise<Message> {
    const conversation = await this.conversationRepository.findDetailById(conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    assertBrandInternalAccess(ctx, conversation.brandId);

    const body = (input.body ?? '').trim();
    const mediaUrl = input.mediaUrl?.trim() || null;
    const messageType: MessageType = input.isInternalNote ? 'TEXT' : (input.messageType ?? 'TEXT');

    if (!input.isInternalNote) {
      if (body.length === 0 && !mediaUrl) {
        throw new ValidationError('Escreva uma mensagem ou anexe um arquivo antes de enviar.');
      }
      if (messageType !== 'TEXT' && !mediaUrl) {
        throw new ValidationError('Mensagens de mídia precisam de um arquivo anexado.');
      }
    } else if (body.length === 0) {
      throw new ValidationError('A nota interna não pode estar vazia.');
    }
    if (body.length > 4096) {
      throw new ValidationError('A mensagem excede o limite de 4.096 caracteres.');
    }

    if (input.isInternalNote) {
      const note = await this.conversationRepository.createMessage({
        conversationId: conversation.id,
        brandId: conversation.brandId,
        externalMessageId: null,
        senderType: 'USER',
        senderUserId: ctx.userId,
        messageType: 'TEXT',
        body,
        mediaUrl: null,
        isInternalNote: true,
        status: 'LOCAL',
      });

      if (conversation.leadId) {
        const excerpt = body.length > 120 ? `${body.slice(0, 117)}...` : body;
        await this.leadRepository.addEvent({
          brandId: conversation.brandId,
          leadId: conversation.leadId,
          conversationId: conversation.id,
          userId: ctx.userId,
          eventType: 'NOTE_ADDED',
          description: `Nota interna adicionada: ${excerpt}`,
          payload: { messageId: note.id },
        });
      }

      this.realtime.emitMessageNew({
        brandId: conversation.brandId,
        conversationId: conversation.id,
        message: note,
      });
      this.realtime.emitConversationUpdated({
        brandId: conversation.brandId,
        conversationId: conversation.id,
        conversation: await this.conversationRepository.findSummaryById(conversation.id),
      });
      await this.auditRepository.record({
        brandId: conversation.brandId,
        userId: ctx.userId,
        action: 'INTERNAL_NOTE_CREATED',
        entityType: 'conversation',
        entityId: conversation.id,
        payload: { messageId: note.id },
        ip,
      });
      return note;
    }

    if (conversation.status === 'CLOSED') {
      throw new ConflictError('Esta conversa está encerrada. Reabra o atendimento para responder.');
    }

    const channel = await this.channelRepository.findById(conversation.channelId);
    if (!channel || channel.brandId !== conversation.brandId) {
      throw new NotFoundError('Canal da conversa não encontrado.');
    }
    if (channel.status !== 'CONNECTED') {
      throw new ConflictError(
        `O canal "${channel.name}" está ${channel.status === 'CONNECTING' ? 'conectando' : 'desconectado'}. Registre uma nota interna ou reconecte o WhatsApp.`,
      );
    }

    const delivery = await this.whatsappGateway.sendMessage({
      channel,
      to: conversation.contact.phone,
      type: messageType,
      body,
      mediaUrl,
    });

    const createdAt = new Date();
    const message = await this.conversationRepository.createMessage({
      conversationId: conversation.id,
      brandId: conversation.brandId,
      externalMessageId: delivery.externalMessageId,
      senderType: 'USER',
      senderUserId: ctx.userId,
      messageType,
      body,
      mediaUrl,
      isInternalNote: false,
      status: delivery.status,
      createdAt,
    });

    await this.conversationRepository.registerOutboundMessage(conversation.id, conversation.brandId, createdAt);

    if (conversation.leadId) {
      const excerpt = body.length > 100 ? `${body.slice(0, 97)}...` : body || 'Mídia enviada';
      await this.leadRepository.addEvent({
        brandId: conversation.brandId,
        leadId: conversation.leadId,
        conversationId: conversation.id,
        userId: ctx.userId,
        eventType: 'MESSAGE_SENT',
        description: `Mensagem enviada: ${excerpt}`,
        payload: { messageId: message.id, simulated: delivery.simulated },
      });
    }

    this.realtime.emitMessageNew({
      brandId: conversation.brandId,
      conversationId: conversation.id,
      message,
    });
    const updatedConversation = await this.conversationRepository.findSummaryById(conversation.id);
    this.realtime.emitConversationUpdated({
      brandId: conversation.brandId,
      conversationId: conversation.id,
      conversation: updatedConversation,
    });

    await this.auditRepository.record({
      brandId: conversation.brandId,
      userId: ctx.userId,
      action: 'MESSAGE_SENT',
      entityType: 'conversation',
      entityId: conversation.id,
      payload: {
        messageId: message.id,
        channelId: channel.id,
        provider: delivery.provider,
        simulated: delivery.simulated,
      },
      ip,
    });

    return message;
  }
}
