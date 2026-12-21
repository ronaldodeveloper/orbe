import type { AccessContext } from '../../../domain/entities/identity';
import type { PortalOverview } from '../../../domain/entities/reports';
import { ForbiddenError, NotFoundError } from '../../../domain/errors/domain-error';
import type { BrandRepository } from '../../../domain/repositories/brand.repository';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import { assertRole } from '../../services/access';

export class GetPortalOverviewUseCase {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly leadRepository: LeadRepository,
  ) {}

  async execute(ctx: AccessContext): Promise<PortalOverview> {
    assertRole(ctx, 'PARTNER');

    // O parceiro enxerga somente a marca vinculada à sua conta e os leads indicados por ele.
    const brandId = ctx.brandIds[0];
    if (!brandId) throw new ForbiddenError('Nenhuma marca vinculada ao seu acesso de parceiro.');

    const brand = await this.brandRepository.findById(brandId);
    if (!brand) throw new NotFoundError('Marca do parceiro não encontrada.');

    const leads = await this.leadRepository.listLeadsForPartner(ctx.userId, brandId);
    const won = leads.filter((lead) => lead.status === 'WON').length;
    const lost = leads.filter((lead) => lead.status === 'LOST').length;
    const open = leads.filter((lead) => lead.status === 'OPEN').length;
    const decided = won + lost;

    return {
      brand: { id: brand.id, name: brand.name, slug: brand.slug, theme: brand.theme },
      metrics: {
        total: leads.length,
        open,
        won,
        lost,
        conversionRate: decided > 0 ? Math.round((won / decided) * 1000) / 10 : 0,
        pipelineValue: leads
          .filter((lead) => lead.status === 'OPEN')
          .reduce((sum, lead) => sum + lead.estimatedValue, 0),
      },
      leads,
    };
  }
}
