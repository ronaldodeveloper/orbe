import type { AccessContext } from '../../../domain/entities/identity';
import type { ReportSummary } from '../../../domain/entities/reports';
import type { ReportRepository } from '../../../domain/repositories/report.repository';
import { assertBrandAccess, assertInternal } from '../../services/access';

export class GetReportSummaryUseCase {
  constructor(private readonly reportRepository: ReportRepository) {}

  async execute(ctx: AccessContext, brandId?: string): Promise<ReportSummary> {
    assertInternal(ctx);
    if (brandId) assertBrandAccess(ctx, brandId);
    return this.reportRepository.getSummary({
      brandIds: ctx.brandIds,
      brandId,
    });
  }
}
