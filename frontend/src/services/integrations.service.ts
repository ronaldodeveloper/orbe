import type { CepAddress, PortalOverview, ReplySuggestion, UploadedFile } from '@/types';
import { apiFetch } from './api';

export const integrationsService = {
  async suggestReply(conversationId: string): Promise<ReplySuggestion> {
    const payload = await apiFetch<{ suggestion: ReplySuggestion }>(`/ai/suggest/${conversationId}`, {
      method: 'POST',
    });
    return payload.suggestion;
  },

  async lookupCep(cep: string): Promise<CepAddress> {
    const digits = cep.replace(/\D/g, '');
    const payload = await apiFetch<{ address: CepAddress }>(`/integrations/cep/${encodeURIComponent(digits)}`);
    return payload.address;
  },

  async portalOverview(): Promise<PortalOverview> {
    const payload = await apiFetch<{ overview: PortalOverview }>('/portal/overview');
    return payload.overview;
  },

  async uploadFile(file: File): Promise<UploadedFile> {
    const form = new FormData();
    form.append('file', file);
    const payload = await apiFetch<{ file: UploadedFile }>('/uploads', { method: 'POST', body: form });
    return payload.file;
  },
};
