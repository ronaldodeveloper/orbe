import type { AiConfig, AiMode, BrandTheme, CustomFieldSchema } from './brand';
import type { Role } from './identity';

// ── Conversas ────────────────────────────────────────────────────────────────
export type ConversationStatus = 'OPEN' | 'WAITING' | 'CLOSED';
export type MessageSenderType = 'CONTACT' | 'USER' | 'AI' | 'SYSTEM';
export type MessageType = 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT' | 'TEMPLATE';
export type MessageStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'RECEIVED' | 'LOCAL';

export interface ConversationContact {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  document: string | null;
  tags: string[];
  customData: Record<string, unknown>;
}

export interface ConversationBrand {
  id: string;
  name: string;
  slug: string;
  theme: BrandTheme;
  customFields: CustomFieldSchema[];
  aiConfig: AiConfig;
}

export interface ConversationStage {
  id: string;
  name: string;
  color: string;
  isWon: boolean;
  isLost: boolean;
}

export interface ConversationUserRef {
  id: string;
  name: string;
  role: Role;
  avatarUrl: string | null;
}

export interface ConversationChannelRef {
  id: string;
  name: string;
  phoneNumber: string;
  status: 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR';
  provider: 'META_CLOUD' | 'EVOLUTION' | 'GATEWAY';
}

export interface ConversationLastMessage {
  body: string;
  senderType: MessageSenderType;
  messageType: MessageType;
  isInternalNote: boolean;
  createdAt: Date;
}

export interface ConversationSummary {
  id: string;
  brandId: string;
  channelId: string;
  contactId: string;
  leadId: string | null;
  assignedUserId: string | null;
  status: ConversationStatus;
  unreadCount: number;
  aiMode: AiMode;
  lastMessageAt: Date;
  createdAt: Date;
  contact: ConversationContact;
  brand: ConversationBrand;
  stage: ConversationStage | null;
  assignedUser: ConversationUserRef | null;
  channel: ConversationChannelRef;
  lastMessage: ConversationLastMessage | null;
  estimatedValue: number | null;
}

export interface LeadRef {
  id: string;
  pipelineId: string;
  stageId: string;
  status: LeadStatus;
  estimatedValue: number;
  lossReason: string | null;
  assignedUserId: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  lead: LeadRef | null;
}

export interface Message {
  id: string;
  conversationId: string;
  brandId: string;
  externalMessageId: string | null;
  senderType: MessageSenderType;
  senderUserId: string | null;
  senderName: string | null;
  messageType: MessageType;
  body: string;
  mediaUrl: string | null;
  isInternalNote: boolean;
  status: MessageStatus;
  createdAt: Date;
}

export interface MessageWithConversation extends Message {
  conversation: ConversationSummary;
}

export interface QuickReply {
  id: string;
  shortcut: string;
  content: string;
}

export interface Task {
  id: string;
  brandId: string;
  leadId: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  title: string;
  dueAt: Date;
  completedAt: Date | null;
  createdAt: Date;
}

export interface LeadEvent {
  id: string;
  leadId: string;
  conversationId: string | null;
  userId: string | null;
  userName: string | null;
  eventType: string;
  description: string;
  payload: Record<string, unknown>;
  createdAt: Date;
}

// ── CRM / Pipelines ──────────────────────────────────────────────────────────
export type LeadStatus = 'OPEN' | 'WON' | 'LOST';

export interface Lead {
  id: string;
  brandId: string;
  contactId: string;
  contactName: string;
  contactPhone: string;
  contactTags: string[];
  pipelineId: string;
  stageId: string;
  stageName: string;
  stageColor: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  partnerUserId: string | null;
  sourceChannelId: string | null;
  estimatedValue: number;
  lossReason: string | null;
  status: LeadStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PipelineStage {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  color: string;
  isWon: boolean;
  isLost: boolean;
}

export interface PipelineStageWithLeads extends PipelineStage {
  leads: Lead[];
}

export interface PipelineBoard {
  pipeline: { id: string; name: string; isDefault: boolean };
  stages: PipelineStageWithLeads[];
}

export interface ContactRecord {
  id: string;
  brandId: string;
  name: string;
  phone: string;
  email: string | null;
  document: string | null;
  customData: Record<string, unknown>;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ContactWithContext extends ContactRecord {
  brandName: string;
  brandSlug: string;
  brandPrimary: string;
  stageName: string | null;
  stageColor: string | null;
  leadStatus: LeadStatus | null;
  estimatedValue: number | null;
  assignedUserName: string | null;
}
