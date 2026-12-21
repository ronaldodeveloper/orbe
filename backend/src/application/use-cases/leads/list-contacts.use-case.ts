import type { ContactWithContext } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import { assertBrandInternalAccess, assertInternal } from '../../services/access';

export class ListContactsUseCase {
  constructor(private readonly leadRepository: LeadRepository) {}

  async execute(
    ctx: AccessContext,
    input: { brandId?: string; search?: string } = {},
  ): Promise<ContactWithContext[]> {
    assertInternal(ctx);
    if (input.brandId) assertBrandInternalAccess(ctx, input.brandId);
    return this.leadRepository.listContacts(ctx.brandIds, {
      brandId: input.brandId,
      search: input.search?.trim() || undefined,
    });
  }
}
