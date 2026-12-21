import type { AiConfig, Brand } from '../../../domain/entities/brand';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandAccess, assertRole } from '../../services/access';

export class UpdateAiConfigUseCase {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, brandId: string, input: AiConfig, ip?: string): Promise<Brand> {
    assertRole(ctx, 'SUPER_ADMIN', 'MANAGER');
    assertBrandAccess(ctx, brandId);

    const existing = await this.brandRepository.findById(brandId);
    if (!existing) throw new NotFoundError('Marca não encontrada.');

    const updated = await this.brandRepository.updateAiConfig(brandId, {
      mode: input.mode,
      systemPrompt: input.systemPrompt.trim(),
      knowledgeBase: input.knowledgeBase.trim(),
      handoffRules: input.handoffRules.trim(),
      tone: input.tone.trim() || 'Consultivo',
    });
    if (!updated) throw new NotFoundError('Marca não encontrada.');

    await this.auditRepository.record({
      brandId,
      userId: ctx.userId,
      action: 'AI_CONFIG_UPDATED',
      entityType: 'brand',
      entityId: brandId,
      payload: { mode: updated.aiConfig.mode, tone: updated.aiConfig.tone },
      ip,
    });

    return updated;
  }
}
