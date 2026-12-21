// ── Tipos compartilhados com a API do Orbe CRM ───────────────────────────────

export type Role = 'SUPER_ADMIN' | 'MANAGER' | 'SDR' | 'AGENT' | 'PARTNER';
export type AiMode = 'AUTO' | 'COPILOT' | 'OFF';
export type ChannelStatus = 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR';
export type ConversationStatus = 'OPEN' | 'WAITING' | 'CLOSED';
export type LeadStatus = 'OPEN' | 'WON' | 'LOST';
export type MessageType = 'TEXT' | 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT' | 'TEMPLATE';
export type SenderType = 'CONTACT' | 'USER' | 'AI' | 'SYSTEM';
export type CustomFieldType = 'text' | 'textarea' | 'select' | 'date' | 'number';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  brandIds: string[];
  createdAt: string;
}

export interface TeamUser extends User {
  isActive: boolean;
}

export interface CustomFieldSchema {
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  placeholder?: string;
  required?: boolean;
}

export interface AiConfig {
  mode: AiMode;
  systemPrompt: string;
  knowledgeBase: string;
  handoffRules: string;
  tone: string;
}

export interface BrandTheme {
  primary: string;
  secondary: string;
}

export interface BrandLite {
  id: string;
  name: string;
  slug: string;
  theme: BrandTheme;
  customFields?: CustomFieldSchema[];
  aiConfig?: AiConfig;
}

export interface Brand extends BrandLite {
  logoUrl: string | null;
  customFields: CustomFieldSchema[];
  aiConfig: AiConfig;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Channel {
  id: string;
  brandId: string;
  name: string;
  provider: string;
  phoneNumber: string;
  externalPhoneNumberId: string | null;
  status: ChannelStatus;
  mode: 'SANDBOX' | 'LIVE' | string;
  metadata: Record<string, unknown>;
  brand: BrandLite;
  createdAt: string;
  updatedAt: string;
}

export interface ContactLite {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  document: string | null;
  tags: string[];
  customData: Record<string, unknown>;
}

export interface StageLite {
  id: string;
  name: string;
  color: string;
  isWon: boolean;
  isLost: boolean;
}

export interface ChannelLite {
  id: string;
  name: string;
  phoneNumber: string;
  status: ChannelStatus;
  provider: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
}

export interface LastMessagePreview {
  body: string;
  senderType: SenderType;
  messageType: MessageType;
  isInternalNote: boolean;
  createdAt: string;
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
  lastMessageAt: string;
  createdAt: string;
  contact: ContactLite;
  brand: BrandLite;
  stage: StageLite | null;
  assignedUser: TeamMember | null;
  channel: ChannelLite | null;
  lastMessage: LastMessagePreview | null;
  estimatedValue: number;
}

export interface Message {
  id: string;
  conversationId: string;
  brandId: string;
  externalMessageId: string | null;
  senderType: SenderType;
  senderUserId: string | null;
  senderName: string | null;
  messageType: MessageType;
  body: string;
  mediaUrl: string | null;
  isInternalNote: boolean;
  status: string;
  createdAt: string;
}

export interface Task {
  id: string;
  brandId: string;
  leadId: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  title: string;
  dueAt: string;
  completedAt: string | null;
  createdAt: string;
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
  createdAt: string;
}

export interface QuickReply {
  id: string;
  shortcut: string;
  content: string;
}

export interface ConversationLeadRef {
  id: string;
  pipelineId: string;
  stageId: string;
  status: LeadStatus;
  estimatedValue: number;
  lossReason: string | null;
  assignedUserId: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  lead: ConversationLeadRef | null;
}

export interface Workspace {
  conversation: ConversationDetail;
  messages: Message[];
  tasks: Task[];
  events: LeadEvent[];
  quickReplies: QuickReply[];
  team: TeamMember[];
}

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
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStage {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  color: string;
  isWon: boolean;
  isLost: boolean;
  leads: Lead[];
}

export interface PipelineBoard {
  pipeline: { id: string; name: string; isDefault: boolean };
  stages: PipelineStage[];
}

export interface Contact {
  id: string;
  brandId: string;
  name: string;
  phone: string;
  email: string | null;
  document: string | null;
  customData: Record<string, unknown>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  brandName: string | null;
  brandSlug: string | null;
  brandPrimary: string | null;
  stageName: string | null;
  stageColor: string | null;
  leadStatus: LeadStatus | null;
  estimatedValue: number | null;
  assignedUserName: string | null;
}

export interface ReportByBrand {
  brandId: string;
  name: string;
  slug: string;
  theme: BrandTheme;
  leads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRate: number;
  pipelineValue: number;
  openConversations: number;
  unreadMessages: number;
  firstResponseSeconds: number | null;
}

export interface ReportByAgent {
  userId: string | null;
  name: string;
  role: Role | 'UNASSIGNED';
  assignedLeads: number;
  wonLeads: number;
  openConversations: number;
  conversionRate: number;
}

export interface ReportSummary {
  totals: {
    leads: number;
    openLeads: number;
    wonLeads: number;
    lostLeads: number;
    conversionRate: number;
    pipelineValue: number;
    openConversations: number;
    unreadMessages: number;
    messagesToday: number;
  };
  firstResponseSeconds: number | null;
  funnel: Array<{
    stageId: string;
    name: string;
    color: string;
    count: number;
    value: number;
    isWon: boolean;
    isLost: boolean;
  }>;
  byBrand: ReportByBrand[];
  byAgent: ReportByAgent[];
  lossReasons: Array<{ reason: string; count: number }>;
  volumeByDay: Array<{ date: string; messages: number; leads: number }>;
}

export interface AuditLog {
  id: string;
  brandId: string | null;
  brandName: string | null;
  userId: string | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  payload: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
}

export interface PortalOverview {
  brand: { id: string; name: string; slug: string; theme: BrandTheme };
  metrics: {
    total: number;
    open: number;
    won: number;
    lost: number;
    conversionRate: number;
    pipelineValue: number;
  };
  leads: Lead[];
}

export interface ReplySuggestion {
  suggestion: string;
  source: 'AI' | 'PLAYBOOK';
  model: string;
  handoffRecommended: boolean;
  generatedAt: string;
}

export interface UploadedFile {
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface CepAddress {
  cep: string;
  street: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  provider: string;
}

export interface AuthPayload {
  accessToken: string;
  user: User;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Array<{ path: string; message: string }>;
  };
}
