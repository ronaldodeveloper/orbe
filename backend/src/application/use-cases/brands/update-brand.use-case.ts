import type { Brand } from '../../../domain/entities/brand';
import type { AccessContext } from '../../../domain/entities/identity';
import { ConflictError, NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertRole } from '../../services/access';
import { isValidHexColor, slugify } from '../../services/slug';

export interface UpdateBrandDto {
  name?: string;
  slug?: string;
  primary?: string;
  secondary?: string;
  isActive?: boolean;
  logoUrl?: string | null;
}

export class UpdateBrandUseCase {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, brandId: string, input: UpdateBrandDto, ip?: string): Promise<Brand> {
    assertRole(ctx, 'SUPER_ADMIN');
    const existing = await this.brandRepository.findById(brandId);
    if (!existing) throw new NotFoundError('Marca não encontrada.');

    const patch: Parameters<BrandRepository['update']>[1] = {};

    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.logoUrl !== undefined) patch.logoUrl = input.logoUrl;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    if (input.slug !== undefined) {
      const slug = slugify(input.slug);
      if (!slug) throw new ValidationError('Slug inválido.');
      if (slug !== existing.slug && (await this.brandRepository.slugExists(slug))) {
        throw new ConflictError('Já existe uma marca com este slug.');
      }
      patch.slug = slug;
    }

    if (input.primary !== undefined || input.secondary !== undefined) {
      const primary = input.primary ?? existing.theme.primary;
      const secondary = input.secondary ?? existing.theme.secondary;
      if (!isValidHexColor(primary) || !isValidHexColor(secondary)) {
        throw new ValidationError('As cores da marca precisam estar no formato hexadecimal (#RRGGBB).');
      }
      patch.theme = { primary: primary.toUpperCase(), secondary: secondary.toUpperCase() };
    }

    const updated = await this.brandRepository.update(brandId, patch);
    if (!updated) throw new NotFoundError('Marca não encontrada.');

    await this.auditRepository.record({
      brandId,
      userId: ctx.userId,
      action: 'BRAND_UPDATED',
      entityType: 'brand',
      entityId: brandId,
      payload: { changes: Object.keys(patch) },
      ip,
    });

    return updated;
  }
}
