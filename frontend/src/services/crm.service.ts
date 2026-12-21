import type { Contact, Lead, LeadStatus, PipelineBoard, Task, TeamMember } from '@/types';
import { apiFetch } from './api';
import { conversationsService } from './conversations.service';

export interface UpdateLeadInput {
  stageId?: string;
  assignedUserId?: string | null;
  estimatedValue?: number;
  status?: LeadStatus;
  lossReason?: string | null;
}

export interface CreateLeadInput {
  brandId: string;
  name: string;
  phone: string;
  email?: string | null;
  document?: string | null;
  estimatedValue?: number;
  stageId?: string;
  assignedUserId?: string | null;
  tags?: string[];
}

export interface UpdateContactInput {
  name?: string;
  email?: string | null;
  document?: string | null;
  customData?: Record<string, unknown>;
  tags?: string[];
}

export interface CreateTaskInput {
  brandId: string;
  leadId: string;
  title: string;
  dueAt: string;
  assignedUserId?: string | null;
}

export const crmService = {
  async getPipelineBoard(brandId: string): Promise<PipelineBoard> {
    const payload = await apiFetch<{ board: PipelineBoard }>(`/pipelines?brandId=${encodeURIComponent(brandId)}`);
    return payload.board;
  },

  async createLead(input: CreateLeadInput): Promise<Lead> {
    const payload = await apiFetch<{ lead: Lead }>('/leads', { method: 'POST', body: input });
    return payload.lead;
  },

  async updateLead(id: string, input: UpdateLeadInput): Promise<Lead> {
    const payload = await apiFetch<{ lead: Lead }>(`/leads/${id}`, { method: 'PATCH', body: input });
    return payload.lead;
  },

  async listContacts(params: { brandId?: string; search?: string } = {}): Promise<Contact[]> {
    const query = new URLSearchParams();
    if (params.brandId) query.set('brandId', params.brandId);
    if (params.search) query.set('search', params.search);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    const payload = await apiFetch<{ contacts: Contact[] }>(`/contacts${suffix}`);
    return payload.contacts;
  },

  async updateContact(id: string, input: UpdateContactInput): Promise<Contact> {
    const payload = await apiFetch<{ contact: Contact }>(`/contacts/${id}`, { method: 'PATCH', body: input });
    return payload.contact;
  },

  async createTask(input: CreateTaskInput): Promise<Task> {
    const payload = await apiFetch<{ task: Task }>('/tasks', { method: 'POST', body: input });
    return payload.task;
  },

  async updateTask(id: string, input: { completed?: boolean; title?: string; dueAt?: string }): Promise<Task> {
    const payload = await apiFetch<{ task: Task }>(`/tasks/${id}`, { method: 'PATCH', body: input });
    return payload.task;
  },

  /**
   * Obtém o time interno com acesso à marca (atendentes elegíveis para transferência/atribuição).
   * Não há endpoint dedicado: o workspace de qualquer conversa da marca já retorna `team`.
   * O resultado é cacheado em memória por marca durante a sessão.
   */
  async getTeam(brandId: string): Promise<TeamMember[]> {
    const cached = teamCache.get(brandId);
    if (cached) return cached;
    const conversations = await conversationsService.list(brandId);
    const first = conversations[0];
    if (!first) {
      teamCache.set(brandId, []);
      return [];
    }
    const workspace = await conversationsService.getWorkspace(first.id);
    teamCache.set(brandId, workspace.team);
    return workspace.team;
  },
};

const teamCache = new Map<string, TeamMember[]>();
