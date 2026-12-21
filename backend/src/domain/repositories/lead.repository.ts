import type {
  ContactRecord,
  ContactWithContext,
  Lead,
  LeadEvent,
  LeadStatus,
  PipelineBoard,
  PipelineStage,
} from '../entities/crm';

export interface ContactFilter {
  brandId?: string;
  search?: string;
}

export interface UpsertContactInput {
  brandId: string;
  name: string;
  phone: string;
  email?: string | null;
  document?: string | null;
  customData?: Record<string, unknown>;
  tags?: string[];
}

export interface UpdateContactInput {
  name?: string;
  email?: string | null;
  document?: string | null;
  customData?: Record<string, unknown>;
  tags?: string[];
}

export interface CreateLeadInput {
  brandId: string;
  contactId: string;
  pipelineId: string;
  stageId: string;
  assignedUserId: string | null;
  partnerUserId?: string | null;
  sourceChannelId?: string | null;
  estimatedValue: number;
}

export interface LeadPatch {
  stageId?: string;
  assignedUserId?: string | null;
  estimatedValue?: number;
  status?: LeadStatus;
  lossReason?: string | null;
}

export interface CreateLeadEventInput {
  brandId: string;
  leadId: string;
  conversationId?: string | null;
  userId?: string | null;
  eventType: string;
  description: string;
  payload?: Record<string, unknown>;
}

export interface LeadRepository {
  listContacts(brandIds: string[], filter?: ContactFilter): Promise<ContactWithContext[]>;
  findContactById(id: string): Promise<ContactRecord | null>;
  findContactByPhone(brandId: string, phone: string): Promise<ContactRecord | null>;
  upsertContact(input: UpsertContactInput): Promise<ContactRecord>;
  updateContact(id: string, brandId: string, input: UpdateContactInput): Promise<ContactRecord | null>;

  getDefaultBoard(brandId: string): Promise<PipelineBoard | null>;
  findDefaultPipeline(brandId: string): Promise<{ id: string; name: string; isDefault: boolean } | null>;
  findStageById(id: string): Promise<(PipelineStage & { brandId: string }) | null>;
  findFirstStage(pipelineId: string): Promise<PipelineStage | null>;
  findLostStage(pipelineId: string): Promise<PipelineStage | null>;
  findLeadById(id: string): Promise<Lead | null>;
  createLead(input: CreateLeadInput): Promise<Lead>;
  updateLead(id: string, patch: LeadPatch): Promise<void>;
  listLeadsForPartner(partnerUserId: string, brandId: string): Promise<Lead[]>;
  listLeadsByBrands(brandIds: string[], partnerUserId?: string): Promise<Lead[]>;

  addEvent(input: CreateLeadEventInput): Promise<LeadEvent>;
  listEventsByLead(leadId: string, brandId: string, limit?: number): Promise<LeadEvent[]>;
}
