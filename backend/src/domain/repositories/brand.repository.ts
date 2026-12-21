import type { AiConfig, Brand, BrandTheme, CustomFieldSchema } from '../entities/brand';
import type { Role } from '../entities/identity';

export interface CreateBrandInput {
  name: string;
  slug: string;
  theme: BrandTheme;
  customFields: CustomFieldSchema[];
  aiConfig: AiConfig;
  isActive: boolean;
}

export interface UpdateBrandInput {
  name?: string;
  slug?: string;
  logoUrl?: string | null;
  theme?: BrandTheme;
  customFields?: CustomFieldSchema[];
  aiConfig?: AiConfig;
  isActive?: boolean;
}

export interface BrandRepository {
  listForUser(userId: string, role: Role): Promise<Brand[]>;
  findById(id: string): Promise<Brand | null>;
  findBySlug(slug: string): Promise<Brand | null>;
  create(input: CreateBrandInput): Promise<Brand>;
  update(id: string, input: UpdateBrandInput): Promise<Brand | null>;
  slugExists(slug: string): Promise<boolean>;
  updateAiConfig(id: string, config: AiConfig): Promise<Brand | null>;
}
