import { randomBytes } from 'node:crypto';
import {
  DEFAULT_AI_CONFIG,
  type AiConfig,
  type Brand,
  type CustomFieldSchema,
} from '../../../domain/entities/brand';
import type { AccessContext } from '../../../domain/entities/identity';
import { ConflictError, ValidationError } from '../../../domain/errors/domain-error';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertRole } from '../../services/access';
import { isValidHexColor, slugify } from '../../services/slug';

export interface CreateBrandDto {
  name: string;
  slug?: string;
  primary: string;
  secondary?: string;
  customFields?: CustomFieldSchema[];
  aiConfig?: Partial<AiConfig>;
}

export class CreateBrandUseCase {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, input: CreateBrandDto, ip?: string): Promise<Brand> {
    assertRole(ctx, 'SUPER_ADMIN');
    if (!isValidHexColor(input.primary)) throw new ValidationError('Informe uma cor primária hexadecimal válida.');

    const secondary = input.secondary ?? input.primary;
    if (!isValidHexColor(secondary)) {
      throw new ValidationError('Informe uma cor secundária hexadecimal válida.');
    }

    const baseSlug = slugify(input.slug ?? input.name);
    if (!baseSlug) throw new ValidationError('Não foi possível gerar um slug para a marca.');

    let slug = baseSlug;
    if (await this.brandRepository.slugExists(slug)) {
      if (input.slug) throw new ConflictError('Já existe uma marca com este slug.');
      slug = `${baseSlug}-${randomBytes(2).toString('hex')}`;
    }

    const brand = await this.brandRepository.create({
      name: input.name.trim(),
      slug,
      theme: { primary: input.primary.toUpperCase(), secondary: secondary.toUpperCase() },
      customFields: input.customFields ?? [],
      aiConfig: { ...DEFAULT_AI_CONFIG, ...(input.aiConfig ?? {}), mode: input.aiConfig?.mode ?? 'COPILOT' },
      isActive: true,
    });

    await this.auditRepository.record({
      brandId: brand.id,
      userId: ctx.userId,
      action: 'BRAND_CREATED',
      entityType: 'brand',
      entityId: brand.id,
      payload: { name: brand.name, slug: brand.slug, theme: brand.theme },
      ip,
    });

    return brand;
  }
}
