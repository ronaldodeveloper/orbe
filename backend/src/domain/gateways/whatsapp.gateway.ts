import type { Channel } from '../entities/channel';
import type { MessageType } from '../entities/crm';

export interface SendWhatsAppInput {
  channel: Channel;
  to: string;
  type: MessageType;
  body: string;
  mediaUrl?: string | null;
}

export interface SendWhatsAppResult {
  externalMessageId: string;
  status: 'SENT' | 'QUEUED';
  simulated: boolean;
  provider: string;
}

export interface WhatsAppGateway {
  sendMessage(input: SendWhatsAppInput): Promise<SendWhatsAppResult>;
}
