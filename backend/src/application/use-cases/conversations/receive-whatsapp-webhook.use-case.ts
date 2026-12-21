import type { Channel } from '../../../domain/entities/channel';
import type { Message, MessageType } from '../../../domain/entities/crm';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { ChannelRepository } from '../../../domain/repositories/channel.repository';
import type { ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';

export interface InboundMessageDto {
  channel: Channel | null;
  externalMessageId: string;
  from: string;
  contactName?: string;
  type: MessageType;
  body?: string;
  mediaUrl?: string | null;
  timestamp?: Date;
}

export interface InboundResult {
  status: 'processed' | 'duplicate' | 'ignored';
  reason?: string;
  conversationId?: string;
  message?: Message;
}

const MEDIA_FALLBACK: Record<MessageType, string> = {
  TEXT: '',
  IMAGE: 'Imagem recebida',
  AUDIO: 'Áudio recebido',
  VIDEO: 'Vídeo recebido',
  DOCUMENT: 'Documento recebido',
  TEMPLATE: 'Modelo recebido',
};

export class ReceiveWhatsAppWebhookUseCase {
  constructor(
    private readonly channelRepository: ChannelRepository,
    private readonly brandRepository: BrandRepository,
    private readonly conversationRepository: ConversationRepository,
    private readonly leadRepository: LeadRepository,
    private readonly realtime: RealtimeGateway,
  ) {}

  async execute(input: InboundMessageDto): Promise<InboundResult> {
    const channel = input.channel;
    if (!channel) return { status: 'ignored', reason: 'channel_not_found' };

    const phone = input.from.replace(/\D/g, '');
    if (phone.length < 8) return { status: 'ignored', reason: 'invalid_phone' };
    if (!input.externalMessageId) return { status: 'ignored', reason: 'missing_message_id' };

    // ── Idempotência: o provedor pode reenviar o mesmo evento várias vezes. ──
    const existing = await this.conversationRepository.findMessageByExternalId(
      channel.brandId,
      input.externalMessageId,
    );
    if (existing) {
      return { status: 'duplicate', conversationId: existing.conversationId };
    }

    const brand = await this.brandRepository.findById(channel.brandId);
    if (!brand || !brand.isActive) return { status: 'ignored', reason: 'brand_inactive' };

    const createdAt = input.timestamp && !Number.isNaN(input.timestamp.getTime()) ? input.timestamp : new Date();
    const messageType: MessageType = input.type;
    const body = (input.body ?? '').trim() || MEDIA_FALLBACK[messageType] || 'Nova mensagem';

    let contact = await this.leadRepository.findContactByPhone(channel.brandId, phone);
    if (!contact) {
      contact = await this.leadRepository.upsertContact({
        brandId: channel.brandId,
        name: input.contactName?.trim() || `Contato ${phone.slice(-4)}`,
        phone,
        tags: ['WhatsApp'],
      });
    }

    let conversation = await this.conversationRepository.findOpenByContactAndChannel(contact.id, channel.id);
    if (!conversation) {
      const pipeline = await this.leadRepository.findDefaultPipeline(channel.brandId);
      const firstStage = pipeline ? await this.leadRepository.findFirstStage(pipeline.id) : null;
      if (!pipeline || !firstStage) return { status: 'ignored', reason: 'pipeline_not_configured' };

      const lead = await this.leadRepository.createLead({
        brandId: channel.brandId,
        contactId: contact.id,
        pipelineId: pipeline.id,
        stageId: firstStage.id,
        assignedUserId: null,
        sourceChannelId: channel.id,
        estimatedValue: 0,
      });

      await this.leadRepository.addEvent({
        brandId: channel.brandId,
        leadId: lead.id,
        userId: null,
        eventType: 'LEAD_CREATED',
        description: `Novo lead via WhatsApp (${channel.name})`,
        payload: { channelId: channel.id, phone },
      });

      conversation = await this.conversationRepository.createConversation({
        brandId: channel.brandId,
        channelId: channel.id,
        contactId: contact.id,
        leadId: lead.id,
        assignedUserId: null,
        aiMode: brand.aiConfig.mode,
        status: 'OPEN',
        lastMessageAt: createdAt,
      });
    }

    let message: Message;
    try {
      message = await this.conversationRepository.createMessage({
        conversationId: conversation.id,
        brandId: channel.brandId,
        externalMessageId: input.externalMessageId,
        senderType: 'CONTACT',
        senderUserId: null,
        messageType,
        body,
        mediaUrl: input.mediaUrl ?? null,
        isInternalNote: false,
        status: 'RECEIVED',
        createdAt,
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        return { status: 'duplicate', conversationId: conversation.id };
      }
      throw error;
    }

    await this.conversationRepository.incrementUnread(conversation.id, channel.brandId, createdAt);

    if (conversation.leadId) {
      await this.leadRepository.addEvent({
        brandId: channel.brandId,
        leadId: conversation.leadId,
        conversationId: conversation.id,
        userId: null,
        eventType: 'MESSAGE_RECEIVED',
        description: `Mensagem recebida de ${contact.name}: ${body.length > 100 ? `${body.slice(0, 97)}...` : body}`,
        payload: { messageId: message.id, channelId: channel.id },
      });
    }

    const updatedConversation = await this.conversationRepository.findSummaryById(conversation.id);
    this.realtime.emitMessageNew({
      brandId: channel.brandId,
      conversationId: conversation.id,
      message,
    });
    this.realtime.emitConversationUpdated({
      brandId: channel.brandId,
      conversationId: conversation.id,
      conversation: updatedConversation,
    });

    return { status: 'processed', conversationId: conversation.id, message };
  }
}
