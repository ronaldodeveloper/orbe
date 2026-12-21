import type { AccessContext } from '../../../domain/entities/identity';
import type { AuditLog } from '../../../domain/entities/reports';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandAccess, assertRole } from '../../services/access';

export class ListAuditLogsUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  async execute(ctx: AccessContext, input: { brandId?: string; limit?: number } = {}): Promise<AuditLog[]> {
    assertRole(ctx, 'SUPER_ADMIN', 'MANAGER');
    if (input.brandId) assertBrandAccess(ctx, input.brandId);
    return this.auditRepository.list({
      brandIds: ctx.brandIds,
      brandId: input.brandId,
      limit: Math.min(Math.max(input.limit ?? 60, 1), 200),
    });
  }
}
