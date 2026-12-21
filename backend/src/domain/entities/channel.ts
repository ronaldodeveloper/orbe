import type { BrandRef } from './brand';

export type ChannelProvider = 'META_CLOUD' | 'EVOLUTION' | 'GATEWAY';
export type ChannelStatus = 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR';

export interface Channel {
  id: string;
  brandId: string;
  name: string;
  provider: ChannelProvider;
  phoneNumber: string;
  externalInstanceId: string | null;
  externalPhoneNumberId: string | null;
  status: ChannelStatus;
  webhookSecret: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

/** Versão exposta pela API: nunca inclui webhookSecret nem tokens do provedor. */
export interface ChannelPublic {
  id: string;
  brandId: string;
  name: string;
  provider: ChannelProvider;
  phoneNumber: string;
  externalPhoneNumberId: string | null;
  status: ChannelStatus;
  mode: 'LIVE' | 'SANDBOX';
  metadata: Record<string, unknown>;
  brand: BrandRef | null;
  createdAt: Date;
  updatedAt: Date;
}
