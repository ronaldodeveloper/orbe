import { randomUUID } from 'node:crypto';
import { env } from '../../../config/env';
import { ExternalServiceError } from '../../../domain/errors/domain-error';
import type {
  SendWhatsAppInput,
  SendWhatsAppResult,
  WhatsAppGateway,
} from '../../../domain/gateways/whatsapp.gateway';
import { logger } from '../../logging/logger';

function simulate(input: SendWhatsAppInput, reason: string): SendWhatsAppResult {
  logger.debug('Envio WhatsApp em modo sandbox', {
    channelId: input.channel.id,
    provider: input.channel.provider,
    reason,
    type: input.type,
  });
  return {
    externalMessageId: `sim_${randomUUID()}`,
    status: 'SENT',
    simulated: true,
    provider: `${input.channel.provider}_SANDBOX`,
  };
}

/**
 * Adapter único para múltiplos provedores:
 *  - META_CLOUD: Graph API oficial (phone_number_id por canal).
 *  - EVOLUTION / GATEWAY: gateways HTTP auto-hospedados via WHATSAPP_GATEWAY_URL.
 * Sem credenciais configuradas, opera em sandbox (persiste a mensagem e devolve um id simulado).
 */
export class WhatsAppCloudAdapter implements WhatsAppGateway {
  async sendMessage(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
    const { channel } = input;
    if (channel.provider === 'META_CLOUD') {
      return this.sendViaMeta(input);
    }
    return this.sendViaGateway(input);
  }

  private async sendViaMeta(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
    const { channel } = input;
    const isSandbox = channel.metadata.sandbox === true;
    if (!env.META_ACCESS_TOKEN || !channel.externalPhoneNumberId || isSandbox) {
      return simulate(input, 'Credenciais Meta ausentes ou canal em sandbox');
    }

    const body: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.to,
    };

    if (input.type === 'TEXT' || input.type === 'TEMPLATE' || !input.mediaUrl) {
      body.type = 'text';
      body.text = { body: input.body, preview_url: true };
    } else if (input.type === 'IMAGE') {
      body.type = 'image';
      body.image = { link: input.mediaUrl, ...(input.body ? { caption: input.body } : {}) };
    } else if (input.type === 'VIDEO') {
      body.type = 'video';
      body.video = { link: input.mediaUrl, ...(input.body ? { caption: input.body } : {}) };
    } else if (input.type === 'AUDIO') {
      body.type = 'audio';
      body.audio = { link: input.mediaUrl };
    } else {
      body.type = 'document';
      body.document = {
        link: input.mediaUrl,
        filename: input.body || 'documento',
        ...(input.body ? { caption: input.body } : {}),
      };
    }

    const url = `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${channel.externalPhoneNumberId}/messages`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.META_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      logger.error('Falha de rede ao chamar a Meta Cloud API', { error, channelId: channel.id });
      throw new ExternalServiceError('Não foi possível alcançar a Meta Cloud API. Tente novamente.');
    }

    if (!response.ok) {
      logger.warn('Meta Cloud API rejeitou a mensagem', {
        status: response.status,
        channelId: channel.id,
      });
      throw new ExternalServiceError(`Meta Cloud API rejeitou o envio (HTTP ${response.status}).`);
    }

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    return {
      externalMessageId: payload.messages?.[0]?.id ?? `meta_${randomUUID()}`,
      status: 'SENT',
      simulated: false,
      provider: 'META_CLOUD',
    };
  }

  private async sendViaGateway(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
    const { channel } = input;
    const isSandbox = channel.metadata.sandbox === true;
    if (!env.WHATSAPP_GATEWAY_URL || !env.WHATSAPP_GATEWAY_API_KEY || isSandbox) {
      return simulate(input, 'Gateway não configurado ou canal em sandbox');
    }

    const base = env.WHATSAPP_GATEWAY_URL.replace(/\/$/, '');
    let response: Response;
    try {
      response = await fetch(`${base}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_GATEWAY_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          instanceId: channel.externalInstanceId,
          to: input.to,
          type: input.type,
          text: input.body,
          mediaUrl: input.mediaUrl ?? null,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      logger.error('Falha de rede ao chamar o gateway WhatsApp', { error, channelId: channel.id });
      throw new ExternalServiceError('Gateway WhatsApp indisponível. Tente novamente.');
    }

    if (!response.ok) {
      throw new ExternalServiceError(`Gateway WhatsApp rejeitou o envio (HTTP ${response.status}).`);
    }

    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      messageId?: string;
      data?: { id?: string };
    };
    return {
      externalMessageId: payload.id ?? payload.messageId ?? payload.data?.id ?? `gw_${randomUUID()}`,
      status: 'SENT',
      simulated: false,
      provider: channel.provider,
    };
  }
}
