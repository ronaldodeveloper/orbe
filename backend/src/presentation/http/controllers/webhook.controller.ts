import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../../../config/env';
import { NotFoundError, UnauthorizedError } from '../../../domain/errors/domain-error';
import type { ChannelRepository } from '../../../domain/repositories/channel.repository';
import type {
  InboundResult,
  ReceiveWhatsAppWebhookUseCase,
} from '../../../application/use-cases/conversations/receive-whatsapp-webhook.use-case';
import type { MessageType } from '../../../domain/entities/crm';
import type { MetaWebhookPayload } from './webhook.types';

function safeCompare(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

export class WebhookController {
  constructor(
    private readonly channelRepository: ChannelRepository,
    private readonly receiveWebhookUseCase: ReceiveWhatsAppWebhookUseCase,
  ) {}

  /** Handshake de verificação exigido pela Meta WhatsApp Cloud API. */
  verifyMeta = (req: Request, res: Response): void => {
    const mode = String(req.query['hub.mode'] ?? '');
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');

    if (mode !== 'subscribe' || !safeCompare(token, env.WEBHOOK_VERIFY_TOKEN)) {
      throw new UnauthorizedError('Token de verificação de webhook inválido.');
    }
    res.status(200).type('text/plain').send(challenge);
  };

  receiveMeta = async (req: Request, res: Response): Promise<void> => {
    if (!this.isValidMetaRequest(req)) {
      throw new UnauthorizedError('Assinatura do webhook inválida.');
    }

    const payload = req.validated?.body as MetaWebhookPayload;
    const counts = { processed: 0, duplicates: 0, ignored: 0 };

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes) {
        const value = change.value;
        if (!value.messages?.length) continue;

        const channel = await this.channelRepository.findByExternalPhoneNumberId(value.metadata.phone_number_id);
        const nameByPhone = new Map<string, string>();
        for (const contact of value.contacts ?? []) {
          if (contact.profile?.name) nameByPhone.set(contact.wa_id, contact.profile.name);
        }

        for (const message of value.messages) {
          const mapped = this.mapMetaMessage(message);
          const result = await this.receiveWebhookUseCase.execute({
            channel,
            externalMessageId: message.id,
            from: message.from,
            contactName: nameByPhone.get(message.from),
            type: mapped.type,
            body: mapped.body,
            mediaUrl: mapped.mediaUrl,
            timestamp: mapped.timestamp,
          });
          counts[result.status === 'processed' ? 'processed' : result.status === 'duplicate' ? 'duplicates' : 'ignored'] += 1;
        }
      }
    }

    res.status(200).json({ received: true, ...counts });
  };

  /** Endpoint genérico para gateways baseados em instância (Evolution, Baileys, Z-API...). */
  receiveGeneric = async (req: Request, res: Response): Promise<void> => {
    const { channelId } = req.validated?.params as { channelId: string };
    const channel = await this.channelRepository.findById(channelId);
    if (!channel) throw new NotFoundError('Canal não encontrado.');

    const providedSecret = req.headers['x-webhook-secret'];
    if (typeof providedSecret !== 'string' || !safeCompare(providedSecret, channel.webhookSecret)) {
      throw new UnauthorizedError('Segredo do webhook inválido.');
    }

    const body = req.validated?.body as {
      messageId: string;
      from: string;
      name?: string;
      text?: string;
      type?: MessageType;
      mediaUrl?: string;
      timestamp?: Date;
    };

    const result: InboundResult = await this.receiveWebhookUseCase.execute({
      channel,
      externalMessageId: body.messageId,
      from: body.from,
      contactName: body.name,
      type: body.type ?? 'TEXT',
      body: body.text,
      mediaUrl: body.mediaUrl ?? null,
      timestamp: body.timestamp,
    });

    res.status(200).json(result);
  };

  private isValidMetaRequest(req: Request): boolean {
    const secretHeader = req.headers['x-webhook-secret'];
    if (typeof secretHeader === 'string' && safeCompare(secretHeader, env.WEBHOOK_VERIFY_TOKEN)) {
      return true;
    }

    if (!env.META_APP_SECRET) return false;

    const signature = req.headers['x-hub-signature-256'];
    if (typeof signature !== 'string' || !signature.startsWith('sha256=') || !req.rawBody) return false;

    const expected =
      'sha256=' + createHmac('sha256', env.META_APP_SECRET).update(req.rawBody).digest('hex');
    return safeCompare(signature, expected);
  }

  private mapMetaMessage(message: NonNullable<NonNullable<MetaWebhookPayload['entry']>[number]['changes'][number]['value']['messages']>[number]): {
    type: MessageType;
    body: string;
    mediaUrl: string | null;
    timestamp?: Date;
  } {
    const seconds = Number(message.timestamp);
    const timestamp = Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : undefined;

    switch (message.type) {
      case 'text':
        return { type: 'TEXT', body: message.text?.body ?? '', mediaUrl: null, timestamp };
      case 'image':
        return {
          type: 'IMAGE',
          body: message.image?.caption ?? '',
          mediaUrl: message.image?.link ?? null,
          timestamp,
        };
      case 'audio':
        return { type: 'AUDIO', body: '', mediaUrl: message.audio?.link ?? null, timestamp };
      case 'video':
        return {
          type: 'VIDEO',
          body: message.video?.caption ?? '',
          mediaUrl: message.video?.link ?? null,
          timestamp,
        };
      case 'document':
        return {
          type: 'DOCUMENT',
          body: message.document?.caption ?? message.document?.filename ?? '',
          mediaUrl: message.document?.link ?? null,
          timestamp,
        };
      case 'button':
        return { type: 'TEXT', body: message.button?.text ?? '', mediaUrl: null, timestamp };
      case 'interactive':
        return {
          type: 'TEXT',
          body: message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title ?? '',
          mediaUrl: null,
          timestamp,
        };
      default:
        return { type: 'TEXT', body: message.text?.body ?? `[${message.type}]`, mediaUrl: null, timestamp };
    }
  }
}
