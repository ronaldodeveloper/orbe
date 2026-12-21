import type { AiConfig, Brand, CustomFieldSchema } from '@/types';
import { apiFetch } from './api';

export interface CreateBrandInput {
  name: string;
  slug?: string;
  primary: string;
  secondary?: string;
  customFields?: CustomFieldSchema[];
  aiConfig?: Partial<AiConfig>;
}

export interface UpdateBrandInput {
  name?: string;
  slug?: string;
  primary?: string;
  secondary?: string;
  isActive?: boolean;
  logoUrl?: string | null;
}

export const brandsService = {
  async list(): Promise<Brand[]> {
    const payload = await apiFetch<{ brands: Brand[] }>('/brands');
    return payload.brands;
  },

  async create(input: CreateBrandInput): Promise<Brand> {
    const payload = await apiFetch<{ brand: Brand }>('/brands', { method: 'POST', body: input });
    return payload.brand;
  },

  async update(id: string, input: UpdateBrandInput): Promise<Brand> {
    const payload = await apiFetch<{ brand: Brand }>(`/brands/${id}`, { method: 'PATCH', body: input });
    return payload.brand;
  },

  async updateAiConfig(id: string, input: AiConfig): Promise<Brand> {
    const payload = await apiFetch<{ brand: Brand }>(`/brands/${id}/ai-config`, { method: 'PUT', body: input });
    return payload.brand;
  },
};
