import type {
  ConversationDetail,
  ConversationStatus,
  ConversationSummary,
  Message,
  MessageSenderType,
  MessageStatus,
  MessageType,
  QuickReply,
} from '../entities/crm';

export interface ConversationFilter {
  brandId?: string;
  statuses?: ConversationStatus[];
}

export interface CreateMessageInput {
  conversationId: string;
  brandId: string;
  externalMessageId: string | null;
  senderType: MessageSenderType;
  senderUserId: string | null;
  messageType: MessageType;
  body: string;
  mediaUrl: string | null;
  isInternalNote: boolean;
  status: MessageStatus;
  createdAt?: Date;
}

export interface CreateConversationInput {
  brandId: string;
  channelId: string;
  contactId: string;
  leadId: string | null;
  assignedUserId: string | null;
  aiMode: 'AUTO' | 'COPILOT' | 'OFF';
  status?: ConversationStatus;
  lastMessageAt: Date;
}

export interface ConversationPatch {
  assignedUserId?: string | null;
  status?: ConversationStatus;
  aiMode?: 'AUTO' | 'COPILOT' | 'OFF';
}

export interface ConversationRepository {
  listSummaries(brandIds: string[], filter?: ConversationFilter): Promise<ConversationSummary[]>;
  findDetailById(id: string): Promise<ConversationDetail | null>;
  findSummaryById(id: string): Promise<ConversationSummary | null>;
  listMessages(conversationId: string, brandId: string): Promise<Message[]>;
  findMessageByExternalId(brandId: string, externalMessageId: string): Promise<Message | null>;
  createMessage(input: CreateMessageInput): Promise<Message>;
  updateConversation(id: string, brandId: string, patch: ConversationPatch): Promise<ConversationSummary | null>;
  markRead(id: string, brandId: string): Promise<boolean>;
  registerOutboundMessage(id: string, brandId: string, at: Date): Promise<void>;
  incrementUnread(id: string, brandId: string, lastMessageAt: Date): Promise<void>;
  findOpenByContactAndChannel(contactId: string, channelId: string): Promise<ConversationSummary | null>;
  createConversation(input: CreateConversationInput): Promise<ConversationSummary>;
  listQuickReplies(brandId: string): Promise<QuickReply[]>;
}
